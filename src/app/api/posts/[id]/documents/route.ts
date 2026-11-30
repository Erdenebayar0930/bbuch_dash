import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { badRequest, forbidden, serverError } from "@/lib/api/auth";
import { resolveStored } from "@/lib/api/fileStore";
import {
  canDownloadDoc,
  canEditDoc,
  driveUnavailable,
  loadDocAccess,
  namesByEmail,
  namesByUid,
  saveGrant,
  type DocAccess,
  type PostDocumentRow,
} from "@/lib/api/postDocuments";
import { db } from "@/lib/db";
import { postDocuments, users } from "@/lib/db/schema";
import {
  GoogleAccountError,
  editUrl,
  grantAccess,
  importToDrive,
  listRevisions,
  restrictCopy,
  revokeAccess,
  updateAccess,
  type DocKind,
} from "@/lib/docs/drive";
import { aimags as AIMAGS } from "@/data/profileOptions";
import { isAdminRole } from "@/lib/permissions";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
type Grant = PostDocumentRow["grants"][string];

/** Шинээр хөрвүүлсэн эсэх — хуучин баримтад «харагч татахгүй» тохиргоог нэг удаа тавина */
const restricted = new Set<string>();

/** Нэг нийтлэлд олон баримт байж болно — хавсралтыг `path`-аар ялгана */
const readPath = (request: NextRequest) => request.nextUrl.searchParams.get("path") ?? "";

/**
 * Баримтын төлөв: засах эрхтэй гишүүд, засварын түүх (Drive revisions).
 * Нийтлэлийг харж чадах хүн бүр түүхийг харна.
 */
export async function GET(request: NextRequest, context: Params) {
  const { id } = await context.params;
  const result = await loadDocAccess(request, id, readPath(request));
  if ("error" in result) return result.error;
  const { access } = result;

  try {
    const doc = access.doc;
    const editorNames = await namesByUid(doc?.editors ?? []);

    let history: { id: string; modifiedTime: string; name: string }[] = [];
    let historyError = "";
    if (doc) {
      try {
        const revisions = await listRevisions(doc.driveFileId);
        const byEmail = await namesByEmail(revisions.map((revision) => revision.email));
        history = revisions.map((revision) => ({
          id: revision.id,
          modifiedTime: revision.modifiedTime,
          name:
            byEmail.get(revision.email.toLowerCase()) || revision.name || revision.email || "Тодорхойгүй",
        }));
      } catch (error) {
        console.error("Засварын түүх уншиж чадсангүй:", error);
        historyError = driveUnavailable(error)
          ? "Google Drive-ийн холболт тасарсан тул засварын түүхийг уншиж чадсангүй."
          : "Засварын түүхийг Google Drive-аас уншиж чадсангүй.";
      }
    }

    return NextResponse.json({
      opened: Boolean(doc),
      canManage: access.canManage,
      canEdit: canEditDoc(access),
      canDownload: canDownloadDoc(access),
      /** Энэ аймгийн гишүүд бүгд засна — цонхонд тайлбарлана */
      aimagLabel: access.aimag ? (AIMAGS.find((item) => item.value === access.aimag)?.label ?? "") : "",
      editors: (doc?.editors ?? []).map((uid) => ({
        uid,
        name: editorNames.get(uid) ?? "Устгагдсан гишүүн",
      })),
      history,
      historyError,
    });
  } catch (error) {
    return serverError(error, "Баримтын мэдээлэл уншихад алдаа гарлаа");
  }
}

/** Анх нээхэд Office файлыг Google Docs/Sheets болгон хөрвүүлнэ */
async function ensureDoc(access: DocAccess): Promise<PostDocumentRow> {
  if (access.doc) return access.doc;

  const local = resolveStored(access.path);
  if (!local) throw new Error("Хавсралтын файл олдсонгүй.");

  const imported = await importToDrive(local, access.name);
  const [row] = await db
    .insert(postDocuments)
    .values({
      postId: access.postId,
      path: access.path,
      driveFileId: imported.id,
      kind: imported.kind,
      createdBy: access.caller.uid,
    })
    // Хоёр хүн зэрэг анх нээвэл — эхнийх нь л үлдэнэ
    .onConflictDoNothing()
    .returning();
  if (row) return row;

  const [existing] = await db
    .select()
    .from(postDocuments)
    .where(and(eq(postDocuments.postId, access.postId), eq(postDocuments.path, access.path)))
    .limit(1);
  if (!existing) throw new Error("Баримт үүсгэж чадсангүй.");
  return existing;
}

/**
 * Баримтыг нээнэ: Google руу хөрвүүлсэн эсэхийг баталгаажуулаад, нээж буй
 * гишүүний и-мэйлд эрх (засах эсвэл зөвхөн харах) олгож холбоосыг буцаана.
 */
export async function POST(request: NextRequest, context: Params) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { path?: string };
  const result = await loadDocAccess(request, id, String(body.path ?? ""));
  if ("error" in result) return result.error;
  const { access } = result;

  const email = (access.caller.email || access.caller.user?.email || "").trim().toLowerCase();
  if (!email) return badRequest("Таны бүртгэлд и-мэйл алга.");

  try {
    let doc = await ensureDoc(access);
    const role: Grant["role"] = canEditDoc({ ...access, doc }) ? "writer" : "reader";
    const grant = doc.grants[access.caller.uid];

    if (!restricted.has(doc.driveFileId)) {
      await restrictCopy(doc.driveFileId);
      restricted.add(doc.driveFileId);
    }

    if (!grant || grant.email !== email) {
      // И-мэйлээ сольсон бол хуучин хаягийн эрхийг хаана
      if (grant) await revokeAccess(doc.driveFileId, grant.permissionId);
      const permissionId = await grantAccess(doc.driveFileId, email, role);
      doc = await saveGrant(doc.id, access.caller.uid, { email, permissionId, role });
    } else if (grant.role !== role) {
      await updateAccess(doc.driveFileId, grant.permissionId, role);
      doc = await saveGrant(doc.id, access.caller.uid, { ...grant, role });
    }

    return NextResponse.json({ url: editUrl(doc.kind as DocKind, doc.driveFileId), role });
  } catch (error) {
    if (error instanceof GoogleAccountError) return badRequest(error.message);
    return driveUnavailable(error) ?? serverError(error, "Баримтыг нээж чадсангүй");
  }
}

/**
 * Засах эрхтэй гишүүдийг солино — зөвхөн нийтлэлийн эзэн эсвэл админ.
 * Аль хэдийн нээж байсан гишүүдийн Drive эрхийг шууд дээшлүүлж/бууруулна,
 * бусад нь дараа нээхдээ зөв эрхээ авна. Эзэн, админы эрх буурахгүй.
 */
export async function PUT(request: NextRequest, context: Params) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { path?: string; editors?: unknown };
  const result = await loadDocAccess(request, id, String(body.path ?? ""));
  if ("error" in result) return result.error;
  const { access } = result;

  if (!access.canManage) return forbidden("Зөвхөн нийтлэлийн эзэн эсвэл админ эрх олгоно.");
  if (!Array.isArray(body.editors) || body.editors.length > 200) {
    return badRequest("Гишүүдийн жагсаалт буруу.");
  }

  const wanted = [
    ...new Set(body.editors.filter((uid): uid is string => typeof uid === "string" && uid.length <= 128)),
  ];

  try {
    const known = await namesByUid(wanted);
    const editors = wanted.filter((uid) => known.has(uid));
    const doc = await ensureDoc(access);

    // Эзэн, админ, аймгийн гишүүд үргэлж засна — тэдний Drive эрхийг бууруулахгүй
    const grantedUids = Object.keys(doc.grants);
    const granted = grantedUids.length
      ? await db
          .select({ uid: users.uid, role: users.role, aimags: users.aimags })
          .from(users)
          .where(inArray(users.uid, grantedUids))
      : [];
    const alwaysWriter = new Set([
      access.authorUid,
      ...granted
        .filter((row) => isAdminRole(row.role) || (!!access.aimag && (row.aimags ?? []).includes(access.aimag)))
        .map((row) => row.uid),
    ]);

    const grants = { ...doc.grants };
    for (const [uid, grant] of Object.entries(grants)) {
      const writer = editors.includes(uid) || alwaysWriter.has(uid);
      if (writer && grant.role !== "writer") {
        await updateAccess(doc.driveFileId, grant.permissionId, "writer");
        grants[uid] = { ...grant, role: "writer" };
      } else if (!writer && grant.role === "writer") {
        // Эрх хасагдсан — Drive зөвшөөрлийг бүрмөсөн хаана (Drive-д нь харагдахгүй).
        // Нийтлэлийг харах эрхтэй бол дараа нээхэд зөвхөн харах эрх авна.
        await revokeAccess(doc.driveFileId, grant.permissionId);
        delete grants[uid];
      }
    }

    /**
     * Шинээр эрх авсан гишүүдийн Gmail хаягт ШУУД засах эрх олгоно — нээхийг
     * хүлээхгүй, баримт тэдний Google Drive-ийн «Shared with me»-д гарна.
     * Google данс биш и-мэйлтэйг алгасаж, анхааруулга буцаана.
     */
    const pending = editors.filter((uid) => !grants[uid]);
    const warnings: string[] = [];
    if (pending.length > 0) {
      const emails = await db
        .select({ uid: users.uid, email: users.email })
        .from(users)
        .where(inArray(users.uid, pending));
      for (const { uid, email: raw } of emails) {
        const email = (raw ?? "").trim().toLowerCase();
        const name = known.get(uid) || email;
        if (!email) {
          warnings.push(`${name}: бүртгэлд и-мэйл алга.`);
          continue;
        }
        try {
          const permissionId = await grantAccess(doc.driveFileId, email, "writer");
          grants[uid] = { email, permissionId, role: "writer" };
        } catch (error) {
          if (!(error instanceof GoogleAccountError)) throw error;
          warnings.push(`${name}: ${email} нь Google данс биш тул эрх олгогдсонгүй.`);
        }
      }
    }

    await db
      .update(postDocuments)
      .set({ editors, grants, updatedAt: new Date() })
      .where(eq(postDocuments.id, doc.id));

    return NextResponse.json({
      editors: editors.map((uid) => ({ uid, name: known.get(uid) ?? "" })),
      warnings,
    });
  } catch (error) {
    return driveUnavailable(error) ?? serverError(error, "Засах эрх хадгалахад алдаа гарлаа");
  }
}
