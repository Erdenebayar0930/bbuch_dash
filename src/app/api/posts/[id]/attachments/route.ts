import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { MAX_POST_FILE_NAME, MAX_POST_MEDIA } from "@/data/postOptions";
import { badRequest, forbidden, serverError } from "@/lib/api/auth";
import { statStored, trashStored } from "@/lib/api/fileStore";
import { readPostRow } from "@/lib/api/postInput";
import { canAttachDocs, loadDocAccess, loadPostForDocs } from "@/lib/api/postDocuments";
import { db } from "@/lib/db";
import { postDocuments, posts } from "@/lib/db/schema";
import { docKindOf, trashDriveFile } from "@/lib/docs/drive";
import { isStoredFileUrl } from "@/lib/storageUrl";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Word/Excel хавсралт нэмнэ — ЗӨВХӨН баримт засах эрхтэй хүн (админ, эзэн,
 * самбарын аймгийн гишүүн, нэмж эрх авсан гишүүн).
 *
 * Файлыг клиент эхлээд `/api/files?scope=posts`-оор өөрийн хавтсанд
 * байршуулаад, энд нийтлэлд холбоно.
 */
export async function POST(request: NextRequest, context: Params) {
  const { id } = await context.params;
  const loaded = await loadPostForDocs(request, id);
  if ("error" in loaded) return loaded.error;
  const { ctx } = loaded;

  if (!(await canAttachDocs(ctx))) {
    return forbidden("Word, Excel файлыг зөвхөн админ эсвэл засах эрхтэй хүн нэмнэ.");
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const url = typeof body.url === "string" ? body.url : "";
  const path = typeof body.path === "string" ? body.path : "";
  const name =
    typeof body.name === "string"
      ? body.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_POST_FILE_NAME)
      : "";

  if (!docKindOf(name)) return badRequest("Зөвхөн Word, Excel файл нэмнэ.");
  if (!isStoredFileUrl(url) || path.includes("..") || !path.startsWith(`posts/${ctx.caller.uid}/`)) {
    return badRequest("Файлын мэдээлэл буруу байна.");
  }
  if (ctx.post.media.length >= MAX_POST_MEDIA) {
    return badRequest(`Хамгийн ихдээ ${MAX_POST_MEDIA} файл оруулна.`);
  }

  try {
    const stored = await statStored(path);
    if (!stored) return badRequest("Байршуулсан файл олдсонгүй.");

    const item = { kind: "file" as const, url, path, name, size: Number(stored.size) || 0 };
    await db
      .update(posts)
      .set({ media: sql`coalesce(${posts.media}, '[]'::jsonb) || ${JSON.stringify([item])}::jsonb` })
      .where(eq(posts.id, id));

    return NextResponse.json({ post: await readPostRow(id) });
  } catch (error) {
    return serverError(error, "Файл нэмэхэд алдаа гарлаа");
  }
}

/**
 * Word/Excel хавсралтыг устгана — ЗӨВХӨН нийтлэлийн эзэн эсвэл админ.
 * Засах эрхтэй бусад хүн (аймгийн гишүүн, нэмж эрх авсан) устгахгүй.
 * Google дээрх хуулбар Drive-ийн хогийн сав руу, сервер дээрх файл
 * `.trash` руу — хоёулаа 30 хоногийн дотор сэргээгдэнэ.
 */
export async function DELETE(request: NextRequest, context: Params) {
  const { id } = await context.params;
  const path = request.nextUrl.searchParams.get("path") ?? "";
  const result = await loadDocAccess(request, id, path);
  if ("error" in result) return result.error;
  const { access } = result;

  if (!access.canManage) {
    return forbidden("Хавсралтыг зөвхөн нийтлэлийн эзэн эсвэл админ устгана.");
  }

  try {
    await db
      .update(posts)
      .set({
        media: sql`coalesce((
          select jsonb_agg(item) from jsonb_array_elements(${posts.media}) item
          where item->>'path' <> ${path}
        ), '[]'::jsonb)`,
      })
      .where(eq(posts.id, id));

    const removed = await db
      .delete(postDocuments)
      .where(and(eq(postDocuments.postId, id), eq(postDocuments.path, path)))
      .returning({ driveFileId: postDocuments.driveFileId });
    await Promise.all(removed.map((doc) => trashDriveFile(doc.driveFileId)));

    await trashStored(path).catch((error) => console.error("Хавсралтын файлыг хогийн сав руу зөөж чадсангүй:", error));
    console.log("[attachments] устгав", { post: id, path, name: access.name, by: access.caller.uid });

    return NextResponse.json({ post: await readPostRow(id) });
  } catch (error) {
    return serverError(error, "Файл устгахад алдаа гарлаа");
  }
}
