"use client";

import { apiFetch } from "./apiClient";
import { DEV_AUTH_BYPASS, DEV_BYPASS_TOKEN } from "./devAuth";
import { auth } from "./firebase";

/** Word/Excel хавсралт уу — Google Docs/Sheets-ээр засаж болно */
export const isEditableDoc = (name: string) => /\.(docx?|xlsx?)$/i.test(name);

export type DocEditor = { uid: string; name: string };
export type DocRevision = { id: string; modifiedTime: string; name: string };

export type DocState = {
  /** Google руу хөрвүүлж нэг ч удаа нээгдсэн эсэх */
  opened: boolean;
  /** Нийтлэлийн эзэн эсвэл админ — засах эрх олгоно */
  canManage: boolean;
  canEdit: boolean;
  /** Татах эрх — зөвхөн эзэн, админ */
  canDownload: boolean;
  /** Самбарын аймаг — тэр аймгийн гишүүд бүгд засна (хоосон бол аймаггүй самбар) */
  aimagLabel: string;
  editors: DocEditor[];
  history: DocRevision[];
  historyError: string;
};

const base = (postId: string) => `/api/posts/${postId}/documents`;

export const getDocState = (postId: string, path: string) =>
  apiFetch<DocState>(`${base(postId)}?path=${encodeURIComponent(path)}`);

/** Google Docs/Sheets холбоос — нээж буй хүнд эрх (засах/харах) олгогдоно */
export const openDoc = (postId: string, path: string) =>
  apiFetch<{ url: string; role: "reader" | "writer" }>(base(postId), { method: "POST", body: { path } });

export const saveDocEditors = (postId: string, path: string, editors: string[]) =>
  apiFetch<{ editors: DocEditor[]; warnings?: string[] }>(base(postId), {
    method: "PUT",
    body: { path, editors },
  });

/** Word/Excel-ээр татна — зөвхөн засах эрхтэй гишүүн (засагдсан бол сүүлийн хувилбар) */
export async function downloadLatestDoc(postId: string, path: string, fallbackName: string) {
  let token = DEV_BYPASS_TOKEN;
  if (!DEV_AUTH_BYPASS) {
    await auth.authStateReady();
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error("Нэвтэрсэн байх шаардлагатай.");
    token = await currentUser.getIdToken();
  }

  const response = await fetch(`${base(postId)}/download?path=${encodeURIComponent(path)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || `Татаж чадсангүй (${response.status})`);
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const name = encoded ? decodeURIComponent(encoded) : fallbackName;

  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
