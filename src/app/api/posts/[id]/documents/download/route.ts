import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { NextResponse } from "next/server";

import { forbidden, serverError } from "@/lib/api/auth";
import { resolveStored } from "@/lib/api/fileStore";
import { canDownloadDoc, driveUnavailable, loadDocAccess } from "@/lib/api/postDocuments";
import { EXPORT, exportLatest, type DocKind } from "@/lib/docs/drive";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const disposition = (fileName: string, ext: string) =>
  `attachment; filename="document.${ext}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;

/**
 * Баримтыг Word/Excel-ээр татна — ЗӨВХӨН нийтлэлийн эзэн эсвэл админ.
 * Бусад нь Google дээр орж засна.
 *
 * Google руу хөрвүүлсэн бол засварууд орсон СҮҮЛИЙН хувилбарыг (Drive export),
 * хараахан нээгдээгүй бол анхны хавсралтыг татна.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const result = await loadDocAccess(request, id, request.nextUrl.searchParams.get("path") ?? "");
  if ("error" in result) return result.error;
  const { access } = result;

  if (!canDownloadDoc(access)) {
    return forbidden("Татах эрх зөвхөн нийтлэлийн эзэн, админд байна. Та Google дээр нээж засна уу.");
  }

  const headers = { "Cache-Control": "private, no-store" };

  try {
    if (!access.doc) {
      const local = resolveStored(access.path);
      if (!local) return NextResponse.json({ error: "Хавсралтын файл олдсонгүй." }, { status: 404 });
      const { size } = await stat(local);
      const ext = /\.([a-z0-9]{1,5})$/i.exec(access.name)?.[1]?.toLowerCase() ?? "bin";
      return new NextResponse(Readable.toWeb(createReadStream(local)) as ReadableStream, {
        headers: {
          ...headers,
          "Content-Type": "application/octet-stream",
          "Content-Length": String(size),
          "Content-Disposition": disposition(access.name, ext),
        },
      });
    }

    const kind = access.doc.kind as DocKind;
    const upstream = await exportLatest(access.doc.driveFileId, kind);
    const base = access.name.replace(/\.[a-z0-9]{1,5}$/i, "") || "Баримт";

    return new NextResponse(upstream.body, {
      headers: {
        ...headers,
        "Content-Type": EXPORT[kind].type,
        "Content-Disposition": disposition(`${base}.${EXPORT[kind].ext}`, EXPORT[kind].ext),
      },
    });
  } catch (error) {
    return driveUnavailable(error) ?? serverError(error, "Баримтыг татаж чадсангүй");
  }
}
