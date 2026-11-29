import { NextResponse } from "next/server";

import { serverError } from "@/lib/api/auth";
import { driveUnavailable, loadDocAccess } from "@/lib/api/postDocuments";
import { EXPORT, exportLatest, type DocKind } from "@/lib/docs/drive";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Засварууд орсон СҮҮЛИЙН хувилбарыг Word/Excel-ээр татна (Drive export).
 * Хараахан нээгдээгүй баримт бол анхны хавсралтыг шууд татна — клиент мэднэ.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const result = await loadDocAccess(request, id, request.nextUrl.searchParams.get("path") ?? "");
  if ("error" in result) return result.error;
  const { access } = result;

  if (!access.doc) return NextResponse.json({ error: "Баримт засагдаагүй байна." }, { status: 404 });

  try {
    const kind = access.doc.kind as DocKind;
    const upstream = await exportLatest(access.doc.driveFileId, kind);
    const base = access.name.replace(/\.[a-z0-9]{1,5}$/i, "") || "Баримт";
    const fileName = `${base}.${EXPORT[kind].ext}`;

    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": EXPORT[kind].type,
        "Content-Disposition": `attachment; filename="document.${EXPORT[kind].ext}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return driveUnavailable(error) ?? serverError(error, "Сүүлийн хувилбарыг татаж чадсангүй");
  }
}
