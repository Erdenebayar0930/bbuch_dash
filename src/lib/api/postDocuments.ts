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
import { docKindOf } from "@/lib/docs/drive";

import type { NextRequest } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PostDocumentRow = typeof postDocuments.$inferSelect;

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

/**
 * Нийтлэлийн хавсралтад хандах эрх — posts API-тай ижил дүрэм:
 * хязгаартай самбарт аймгийн харьяалал, зөвшөөрөгдөөгүй нийтлэлд зөвхөн
 * эзэн, админ, зөвшөөрөгч. Хавсралт нь Word/Excel байх ёстой.
 */
export async function loadDocAccess(
  request: NextRequest,
  postId: string,
  path: string
): Promise<{ error: NextResponse } | { access: DocAccess }> {
  const auth = await requireActiveUser(request);
  if ("error" in auth) return { error: auth.error ?? unauthorized() };
  const { caller } = auth;

  if (!UUID.test(postId) || !path) return { error: badRequest("Хавсралт буруу байна.") };

  const [post] = await db
    .select({ board: posts.board, status: posts.status, authorUid: posts.authorUid, media: posts.media })
    .from(posts)
    .where(eq(posts.id, postId))
    .limit(1);
  if (!post) return { error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }) };

  const restricted = isPostBoard(post.board) ? RESTRICTED_BOARDS[post.board] : undefined;
  if (restricted) {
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

  const file = (post.media ?? []).find((item) => item.kind === "file" && item.path === path);
  if (!file || !docKindOf(file.name ?? "")) {
    return { error: badRequest("Зөвхөн Word, Excel хавсралтыг засах боломжтой.") };
  }

  const [doc] = await db
    .select()
    .from(postDocuments)
    .where(and(eq(postDocuments.postId, postId), eq(postDocuments.path, path)))
    .limit(1);

  const aimag = isPostBoard(post.board) ? boardAimag(post.board) : null;

  return {
    access: {
      caller,
      postId,
      path,
      name: file.name ?? "Баримт",
      canManage: isAuthor || isAdmin,
      aimag,
      aimagMember: !!aimag && (caller.user?.aimags ?? []).includes(aimag),
      authorUid: post.authorUid,
      doc: doc ?? null,
    },
  };
}

/**
 * Засах эрхтэй юу — эзэн, админ, самбарын аймгийн бүх гишүүн, мөн нэмж
 * эрх олгосон гишүүн (аймгаас гаднах хүн, эсвэл аймаггүй самбарт).
 */
export const canEditDoc = (access: DocAccess) =>
  access.canManage || access.aimagMember || (access.doc?.editors ?? []).includes(access.caller.uid);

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
