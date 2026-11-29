import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { RESTRICTED_BOARDS, isPostBoard } from "@/data/postOptions";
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

  return {
    access: {
      caller,
      postId,
      path,
      name: file.name ?? "Баримт",
      canManage: isAuthor || isAdmin,
      authorUid: post.authorUid,
      doc: doc ?? null,
    },
  };
}

/** Засах эрхтэй юу — эзэн, админ, эрх олгосон гишүүн */
export const canEditDoc = (access: DocAccess) =>
  access.canManage || (access.doc?.editors ?? []).includes(access.caller.uid);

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
