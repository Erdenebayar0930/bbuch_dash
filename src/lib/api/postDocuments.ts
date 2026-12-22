import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { RESTRICTED_BOARDS, boardAimag, isPostBoard } from "@/data/postOptions";
import {
  badRequest,
  forbidden,
  isAdminRole,
  requireActiveUser,
  requireAimag,
  unauthorized,
  type Caller,
} from "@/lib/api/auth";
import { canApprovePosts, readPostApprovers } from "@/lib/api/postReview";
import { db } from "@/lib/db";
import { postDocuments, posts, users } from "@/lib/db/schema";
import { docKindOf, revokeAccess, updateAccess } from "@/lib/docs/drive";

import type { NextRequest } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PostDocumentRow = typeof postDocuments.$inferSelect;
export type DocGrant = PostDocumentRow["grants"][string];

export type DocAccess = {
  caller: Caller;
  postId: string;
  path: string;
  /** Хавсралтын анхны нэр */
  name: string;
  /** Нийтлэлийн эзэн эсвэл админ — засах эрх олгоно */
  canManage: boolean;
  /** Самбарын аймгийн гишүүн — аймгийн бүх гишүүн засна */
  aimagMember: boolean;
  /** Самбар аль аймгийнх (null — Нүүр, Санхүү) */
  aimag: string | null;
  authorUid: string | null;
  doc: PostDocumentRow | null;
};

export type PostDocContext = {
  caller: Caller;
  postId: string;
  post: { board: string; status: string; authorUid: string | null; media: PostMediaItem[] };
  isAdmin: boolean;
  isAuthor: boolean;
  /** Самбар аль аймгийнх (null — Нүүр, Санхүү) */
  aimag: string | null;
  aimagMember: boolean;
};

type PostMediaItem = NonNullable<(typeof posts.$inferSelect)["media"]>[number];

/**
 * Нийтлэлийг харах эрх — posts API-тай ижил дүрэм: хязгаартай самбарт
 * аймгийн харьяалал, зөвшөөрөгдөөгүй нийтлэлд зөвхөн эзэн, админ, зөвшөөрөгч.
 */
export async function loadPostForDocs(
  request: NextRequest,
  postId: string
): Promise<{ error: NextResponse } | { ctx: PostDocContext }> {
  const auth = await requireActiveUser(request);
  if ("error" in auth) return { error: auth.error ?? unauthorized() };
  const { caller } = auth;

  if (!UUID.test(postId)) return { error: badRequest("Нийтлэл буруу байна.") };

  const [post] = await db
    .select({
      board: posts.board,
      status: posts.status,
      authorUid: posts.authorUid,
      media: posts.media,
      isPublic: posts.isPublic,
    })
    .from(posts)
    .where(eq(posts.id, postId))
    .limit(1);
  if (!post) return { error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }) };

  const restricted = isPostBoard(post.board) ? RESTRICTED_BOARDS[post.board] : undefined;
  // «Бүх хүнд» нийтлэлийн Word-ыг аймгийн бус хүн ч үзнэ (засах эрх нь аймгийнхад л)
  if (restricted && !post.isPublic) {
    const aimag = await requireAimag(request, restricted);
    if ("error" in aimag) return { error: aimag.error ?? unauthorized() };
  }

  const isAdmin = isAdminRole(caller.user?.role);
  const isAuthor = post.authorUid === caller.uid;
  if (post.status !== "approved" && !isAuthor && !isAdmin) {
    if (!canApprovePosts(caller, await readPostApprovers())) {
      return { error: forbidden("Энэ нийтлэл хараахан зөвшөөрөгдөөгүй байна.") };
    }
  }

  const aimag = isPostBoard(post.board) ? boardAimag(post.board) : null;

  return {
    ctx: {
      caller,
      postId,
      post: { ...post, media: post.media ?? [] },
      isAdmin,
      isAuthor,
      aimag,
      aimagMember: !!aimag && (caller.user?.aimags ?? []).includes(aimag),
    },
  };
}

/**
 * Нийтлэлийн хавсралтад хандах эрх. Хавсралт нь Word/Excel байх ёстой.
 */
export async function loadDocAccess(
  request: NextRequest,
  postId: string,
  path: string
): Promise<{ error: NextResponse } | { access: DocAccess }> {
  if (!path) return { error: badRequest("Хавсралт буруу байна.") };
  const loaded = await loadPostForDocs(request, postId);
  if ("error" in loaded) return loaded;
  const { ctx } = loaded;

  const file = ctx.post.media.find((item) => item.kind === "file" && item.path === path);
  if (!file || !docKindOf(file.name ?? "")) {
    return { error: badRequest("Зөвхөн Word, Excel хавсралтыг засах боломжтой.") };
  }

  const [doc] = await db
    .select()
    .from(postDocuments)
    .where(and(eq(postDocuments.postId, postId), eq(postDocuments.path, path)))
    .limit(1);

  return {
    access: {
      caller: ctx.caller,
      postId,
      path,
      name: file.name ?? "Баримт",
      canManage: ctx.isAuthor || ctx.isAdmin,
      aimag: ctx.aimag,
      aimagMember: ctx.aimagMember,
      authorUid: ctx.post.authorUid,
      doc: doc ?? null,
    },
  };
}

/**
 * Нийтлэлд Word/Excel хавсралт НЭМЭХ эрх — баримт засах эрхтэй хүн: админ,
 * нийтлэлийн эзэн, самбарын аймгийн гишүүн, эсвэл энэ нийтлэлийн аль нэг
 * баримтад нэмж засах эрх авсан гишүүн.
 */
export async function canAttachDocs(ctx: PostDocContext): Promise<boolean> {
  if (ctx.isAdmin || ctx.isAuthor || ctx.aimagMember) return true;
  const [row] = await db
    .select({ id: postDocuments.id })
    .from(postDocuments)
    .where(
      and(
        eq(postDocuments.postId, ctx.postId),
        sql`${postDocuments.editors} @> ${JSON.stringify([ctx.caller.uid])}::jsonb`
      )
    )
    .limit(1);
  return !!row;
}

/**
 * Засах эрхтэй юу — эзэн, админ, самбарын аймгийн бүх гишүүн, мөн нэмж
 * эрх олгосон гишүүн (аймгаас гаднах хүн, эсвэл аймаггүй самбарт).
 */
export const canEditDoc = (access: DocAccess) =>
  access.canManage || access.aimagMember || (access.doc?.editors ?? []).includes(access.caller.uid);

/**
 * Татах эрх — ЗӨВХӨН нийтлэлийн эзэн эсвэл админ. Бусад засах эрхтэй хүн
 * (аймгийн гишүүн, нэмж эрх авсан) Google дээр орж засна, татахгүй.
 */
export const canDownloadDoc = (access: DocAccess) => access.canManage;

/**
 * Google Drive-ийн холболтын алдаа (холбоогүй, зөвшөөрөл хүчингүй) — хэрэглэгчид
 * ерөнхий «алдаа гарлаа»-гийн оронд ойлгомжтой тайлбар (503) буцаана.
 */
export function driveUnavailable(error: unknown): NextResponse | null {
  const message = error instanceof Error ? error.message : "";
  if (!/холбогдоогүй|invalid_grant|токен авч чадсангүй/i.test(message)) return null;
  console.error("Google Drive холболт ажиллахгүй байна:", message);
  return NextResponse.json(
    {
      error:
        "Google Drive-ийн холболт тасарсан байна. Супер админ «Нөөцлөлт» хуудаснаас " +
        "Google Drive-ыг дахин холбосны дараа баримт нээгдэнэ.",
    },
    { status: 503 }
  );
}

/** uid → «Овог Нэр» */
export async function namesByUid(uids: string[]): Promise<Map<string, string>> {
  if (uids.length === 0) return new Map();
  const rows = await db
    .select({ uid: users.uid, firstName: users.firstName, lastName: users.lastName, email: users.email })
    .from(users)
    .where(inArray(users.uid, uids));
  return new Map(rows.map((row) => [row.uid, [row.lastName, row.firstName].filter(Boolean).join(" ") || row.email]));
}

/** и-мэйл (жижиг үсгээр) → «Овог Нэр» — засварын түүхэд Google-ийн нэрийн оронд */
export async function namesByEmail(emails: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(emails.filter(Boolean).map((email) => email.toLowerCase()))];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(inArray(sql`lower(${users.email})`, unique));
  return new Map(
    rows.map((row) => [row.email.toLowerCase(), [row.lastName, row.firstName].filter(Boolean).join(" ")])
  );
}

/** Нэг гишүүний Drive эрхийг хадгална — jsonb_set: зэрэг нээсэн бусдынхыг дарахгүй */
export async function saveGrant(docId: string, uid: string, grant: DocGrant): Promise<PostDocumentRow> {
  const [row] = await db
    .update(postDocuments)
    .set({
      grants: sql`jsonb_set(${postDocuments.grants}, ${`{${uid}}`}::text[], ${JSON.stringify(grant)}::jsonb, true)`,
      updatedAt: new Date(),
    })
    .where(eq(postDocuments.id, docId))
    .returning();
  return row;
}

/** Гишүүний Drive эрхийн бичлэгийг хасна */
export async function removeGrant(docId: string, uid: string) {
  await db
    .update(postDocuments)
    .set({ grants: sql`${postDocuments.grants} - ${uid}::text`, updatedAt: new Date() })
    .where(eq(postDocuments.id, docId));
}

/**
 * Гишүүний аймаг, эрх, төлөв өөрчлөгдсөн (эсвэл устгагдсан) үед түүний Drive
 * дээрх баримтын эрхийг дахин тооцно.
 *
 * - Засах эрхтэй хэвээр (эзэн, админ, самбарын аймгийн гишүүн, нэмж эрх
 *   олгосон) → засах эрх.
 * - Засах эрхээ АЛДСАН (жишээ нь аймгаасаа гарсан) → Drive зөвшөөрлийг
 *   бүрмөсөн цуцална: баримт түүний Google Drive-д харагдахаа больж, засах,
 *   татах боломжгүй болно.
 * - Зөвхөн харагч байсан бол нийтлэлийг харах эрхтэй хэвээр үед л үлдэнэ.
 *
 * Drive-ийн алдаа нэг баримт дээр гарсан ч бусдыг үргэлжлүүлнэ.
 */
export async function syncMemberDocAccess(uid: string): Promise<void> {
  const rows = await db
    .select({ doc: postDocuments, board: posts.board, authorUid: posts.authorUid, isPublic: posts.isPublic })
    .from(postDocuments)
    .innerJoin(posts, eq(posts.id, postDocuments.postId))
    .where(sql`${postDocuments.grants} ->> ${uid}::text is not null`);
  if (rows.length === 0) return;

  const [user] = await db
    .select({ role: users.role, aimags: users.aimags, status: users.status })
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  const active = user?.status === "active";
  const isAdmin = active && isAdminRole(user?.role);
  const memberAimags = user?.aimags ?? [];

  for (const { doc, board, authorUid, isPublic } of rows) {
    const grant = doc.grants[uid];
    if (!grant) continue;

    const aimag = isPostBoard(board) ? boardAimag(board) : null;
    const restricted = isPostBoard(board) ? RESTRICTED_BOARDS[board] : undefined;
    const canView = active && (isAdmin || !restricted || isPublic || memberAimags.includes(restricted));
    const canEdit =
      canView &&
      (isAdmin || authorUid === uid || (!!aimag && memberAimags.includes(aimag)) || doc.editors.includes(uid));

    try {
      if (canEdit) {
        if (grant.role !== "writer") {
          await updateAccess(doc.driveFileId, grant.permissionId, "writer");
          await saveGrant(doc.id, uid, { ...grant, role: "writer" });
        }
      } else if (grant.role === "writer" || !canView) {
        await revokeAccess(doc.driveFileId, grant.permissionId);
        await removeGrant(doc.id, uid);
      }
    } catch (error) {
      console.error(`Баримтын эрхийг шинэчилж чадсангүй (${doc.id}, ${uid}):`, error);
    }
  }
}
