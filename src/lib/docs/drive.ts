import "server-only";

import { readFile } from "node:fs/promises";

import { accessToken, call, ensureFolder } from "@/lib/backup/drive";

/**
 * Нийтлэлийн Word/Excel хавсралтыг Google Docs/Sheets болгож засах.
 *
 * Нөөцлөлтийн холбосон Google данс (`drive.file` эрх) ашиглана — апп өөрөө
 * үүсгэсэн файлд л хандана, хэрэглэгчийн бусад файл нээгдэхгүй. Файлууд
 * нөөцлөлтөөс ТУСДАА фолдерт байна.
 *
 * Хэн нээх/засахыг ХОЛБООСООР биш, гишүүн бүрийн и-мэйлд Drive зөвшөөрөл
 * олгож хянана («холбоостой хэн бүхэн» нээлттэй БИШ).
 */

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_NAME = "bbuch-документ";

export type DocKind = "document" | "spreadsheet";

/** Хавсралтын өргөтгөл → Google-ийн төрөл ба экспортлох Office формат */
const KINDS: Record<string, { kind: DocKind; source: string }> = {
  doc: { kind: "document", source: "application/msword" },
  docx: {
    kind: "document",
    source: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  xls: { kind: "spreadsheet", source: "application/vnd.ms-excel" },
  xlsx: {
    kind: "spreadsheet",
    source: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
};

const GOOGLE_TYPE: Record<DocKind, string> = {
  document: "application/vnd.google-apps.document",
  spreadsheet: "application/vnd.google-apps.spreadsheet",
};

/** Сүүлийн хувилбарыг татахдаа ямар форматаар */
export const EXPORT: Record<DocKind, { type: string; ext: string }> = {
  document: { type: KINDS.docx.source, ext: "docx" },
  spreadsheet: { type: KINDS.xlsx.source, ext: "xlsx" },
};

const extOf = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? "";

/** Засаж болох хавсралт уу — Word, Excel */
export const docKindOf = (name: string): DocKind | null => KINDS[extOf(name)]?.kind ?? null;

export const editUrl = (kind: DocKind, fileId: string) =>
  `https://docs.google.com/${kind === "document" ? "document" : "spreadsheets"}/d/${fileId}/edit`;

/** Фолдерын ID — процесс бүрд нэг л удаа хайна */
let folderPromise: Promise<string> | null = null;
function docsFolder(): Promise<string> {
  folderPromise ??= accessToken()
    .then((token) => ensureFolder(token, FOLDER_NAME))
    .then((folder) => folder.id)
    .catch((error) => {
      folderPromise = null;
      throw error;
    });
  return folderPromise;
}

/**
 * Диск дээрх Office файлыг Google Docs/Sheets болгон байршуулна (multipart).
 * Хавсралт 25MB-аас хэтрэхгүй тул санах ойд уншихад болно.
 */
export async function importToDrive(localPath: string, name: string): Promise<{ id: string; kind: DocKind }> {
  const meta = KINDS[extOf(name)];
  if (!meta) throw new Error("Зөвхөн Word, Excel файлыг засах боломжтой.");

  const [token, folderId, content] = await Promise.all([accessToken(), docsFolder(), readFile(localPath)]);
  const boundary = `bbuch${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    // Google-д өргөтгөлгүй нэрээр харагдана
    name: name.replace(/\.[a-z0-9]{1,5}$/i, ""),
    parents: [folderId],
    mimeType: GOOGLE_TYPE[meta.kind],
    // Засагчид Google дотроос дур мэдэн хуваалцахгүй — эрхийг апп л удирдана
    writersCanShare: false,
    // Зөвхөн харах эрхтэй хүн Google дотроос татах, хэвлэх, хуулах боломжгүй
    copyRequiresWriterPermission: true,
  });

  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: ${meta.source}\r\n\r\n`
    ),
    content,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  const response = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id&supportsAllDrives=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Google Drive руу хөрвүүлж чадсангүй (${response.status}): ${text.slice(0, 200)}`);
  }

  const { id } = (await response.json()) as { id: string };
  return { id, kind: meta.kind };
}

/**
 * Гишүүний и-мэйлд эрх олгоно (мэдэгдэл И-МЭЙЛ ИЛГЭЭХГҮЙ — апп өөрөө нээнэ).
 * И-мэйл нь Google данс биш бол Drive татгалзана — ойлгомжтой мессеж буцаана.
 */
export async function grantAccess(fileId: string, email: string, role: "reader" | "writer"): Promise<string> {
  const token = await accessToken();
  const response = await fetch(
    `${API}/files/${fileId}/permissions?sendNotificationEmail=false&supportsAllDrives=true&fields=id`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "user", role, emailAddress: email }),
    }
  );

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (response.status === 400 && /invalidSharingRequest|notification/i.test(text)) {
      throw new GoogleAccountError(email);
    }
    throw new Error(`Drive-ийн эрх олгож чадсангүй (${response.status}): ${text.slice(0, 200)}`);
  }

  return ((await response.json()) as { id: string }).id;
}

export class GoogleAccountError extends Error {
  constructor(email: string) {
    super(
      `${email} нь Google данс биш тул Google Docs нээгдэхгүй. ` +
        "Профайлдаа Gmail (эсвэл Google данстай) и-мэйл бүртгүүлнэ үү."
    );
    this.name = "GoogleAccountError";
  }
}

/**
 * Өмнө нь үүссэн баримтад ч «зөвхөн харагч татахгүй» тохиргоог тавина.
 * Аль хэдийн тавигдсан бол Drive өөрчлөхгүй — давтан дуудахад аюулгүй.
 */
export async function restrictCopy(fileId: string) {
  await call(`/files/${fileId}?supportsAllDrives=true&fields=id`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ copyRequiresWriterPermission: true, writersCanShare: false }),
  });
}

export async function updateAccess(fileId: string, permissionId: string, role: "reader" | "writer") {
  await call(`/files/${fileId}/permissions/${permissionId}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
}

/** Эрхийг цуцална — аль хэдийн байхгүй бол алгасна */
export async function revokeAccess(fileId: string, permissionId: string) {
  try {
    await call(`/files/${fileId}/permissions/${permissionId}?supportsAllDrives=true`, { method: "DELETE" });
  } catch (error) {
    if (!(error instanceof Error && /\(404\)/.test(error.message))) throw error;
  }
}

export type Revision = {
  id: string;
  modifiedTime: string;
  name: string;
  email: string;
};

/** Засварын түүх — Drive-ийн revisions, шинэ нь эхэндээ */
export async function listRevisions(fileId: string): Promise<Revision[]> {
  const params = new URLSearchParams({
    fields: "revisions(id,modifiedTime,lastModifyingUser(displayName,emailAddress))",
    pageSize: "200",
  });
  const response = await call(`/files/${fileId}/revisions?${params}`);
  const data = (await response.json()) as {
    revisions?: {
      id: string;
      modifiedTime: string;
      lastModifyingUser?: { displayName?: string; emailAddress?: string };
    }[];
  };

  return (data.revisions ?? [])
    .map((revision) => ({
      id: revision.id,
      modifiedTime: revision.modifiedTime,
      name: revision.lastModifyingUser?.displayName ?? "",
      email: revision.lastModifyingUser?.emailAddress ?? "",
    }))
    .reverse();
}

/** Сүүлийн хувилбарыг Office форматаар (засварууд орсон) */
export async function exportLatest(fileId: string, kind: DocKind): Promise<Response> {
  return call(`/files/${fileId}/export?mimeType=${encodeURIComponent(EXPORT[kind].type)}`);
}

/** Нийтлэл/хавсралт устахад — Drive дээрх хуулбарыг хогийн сав руу */
export async function trashDriveFile(fileId: string) {
  try {
    await call(`/files/${fileId}?supportsAllDrives=true`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (error) {
    console.error("Drive дээрх баримтыг устгаж чадсангүй:", error);
  }
}
