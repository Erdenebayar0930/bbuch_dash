"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Download, ExternalLink, History, Trash2, UserPlus, X } from "lucide-react";

import { apiFetch } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/dateFormat";
import {
  downloadLatestDoc,
  getDocState,
  openDoc,
  saveDocEditors,
  type DocEditor,
  type DocState,
} from "@/lib/postDocuments";

type Member = { uid: string; name: string };

let membersCache: Promise<Member[]> | null = null;
const loadMembers = () => {
  membersCache ??= apiFetch<{ users: Member[] }>("/api/users/names")
    .then((data) => data.users ?? [])
    .catch((error) => {
      membersCache = null;
      throw error;
    });
  return membersCache;
};

/**
 * Google-д нээх — popup хаагдахаас сэргийлж цонхыг ДАРСАН МӨЧИД нээгээд,
 * холбоос ирмэгц хаягийг нь солино.
 */
export async function openInGoogle(postId: string, path: string) {
  const tab = window.open("about:blank", "_blank");
  try {
    const { url } = await openDoc(postId, path);
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}

type PostDocumentPanelProps = {
  postId: string;
  path: string;
  name: string;
  onClose: () => void;
  /** Хавсралтыг устгах — зөвхөн нийтлэлийн эзэн, админд товч гарна (сервер ч шалгана) */
  onRemove?: () => Promise<void>;
};

/**
 * Хавсаргасан Word/Excel-ийн цонх: Google-д нээж засах, сүүлийн хувилбарыг
 * татах, засах эрх олгох (эзэн/админ), засварласан хүмүүсийн түүх.
 */
export default function PostDocumentPanel({ postId, path, name, onClose, onRemove }: PostDocumentPanelProps) {
  const [state, setState] = useState<DocState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "open" | "download" | "save" | "remove">("");
  const [editors, setEditors] = useState<DocEditor[]>([]);
  const [dirty, setDirty] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [query, setQuery] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const load = useCallback(async () => {
    setError("");
    try {
      const next = await getDocState(postId, path);
      setState(next);
      setEditors(next.editors);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ачаалахад алдаа гарлаа.");
    }
  }, [postId, path]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!state?.canManage) return;
    loadMembers()
      .then(setMembers)
      .catch((err) => console.error("Гишүүдийн нэр уншихад алдаа гарлаа:", err));
  }, [state?.canManage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (kind: "open" | "download" | "save" | "remove", task: () => Promise<void>) => {
    setBusy(kind);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Алдаа гарлаа.");
    } finally {
      setBusy("");
    }
  };

  const taken = useMemo(() => new Set(editors.map((editor) => editor.uid)), [editors]);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return members
      .filter((member) => !taken.has(member.uid) && member.name.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [members, taken, query]);

  const button =
    "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-theme-sm font-medium transition-colors disabled:opacity-50";

  return createPortal(
    <div
      className="fixed inset-0 z-[999990] flex items-start justify-center overflow-y-auto bg-gray-900/50 p-4 sm:items-center"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={name}
        className="relative w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Хаах"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300"
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>

        <h3 className="break-words pr-12 text-lg font-semibold text-gray-900 dark:text-white">{name}</h3>
        <p className="mt-1 text-theme-xs text-gray-500 dark:text-gray-400">
          Google Docs/Sheets-ээр нээгдэнэ. Google данстай и-мэйлээрээ нэвтэрсэн байх шаардлагатай.
        </p>

        {error && (
          <p className="mt-4 rounded-lg bg-error-50 px-3 py-2 text-theme-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!state || busy !== ""}
            onClick={() => run("open", () => openInGoogle(postId, path).then(load))}
            className={`${button} bg-accent-600 text-white hover:bg-accent-700`}
          >
            <ExternalLink className="h-4 w-4" strokeWidth={1.8} />
            {busy === "open" ? "Нээж байна..." : state?.canEdit ? "Нээж засах" : "Нээж харах"}
          </button>
          {state?.canDownload && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => run("download", () => downloadLatestDoc(postId, path, name))}
              className={`${button} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300`}
            >
              <Download className="h-4 w-4" strokeWidth={1.8} />
              {busy === "download" ? "Татаж байна..." : state.opened ? "Сүүлийн хувилбар татах" : "Татах"}
            </button>
          )}
          {state?.canManage && onRemove && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => {
                if (!window.confirm(`«${name}» файлыг устгах уу? Google дээрх хуулбар хогийн сав руу орж, 30 хоногийн дотор сэргээж болно.`)) return;
                void run("remove", onRemove);
              }}
              className={`${button} ml-auto border border-error-200 bg-white text-error-600 hover:bg-error-50 dark:border-error-500/30 dark:bg-transparent dark:text-error-400 dark:hover:bg-error-500/10`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.8} />
              {busy === "remove" ? "Устгаж байна..." : "Устгах"}
            </button>
          )}
        </div>

        {/* Засах эрх — эзэн/админ удирдана, бусад нь жагсаалтыг харна */}
        <section className="mt-6">
          <h4 className="flex items-center gap-1.5 text-theme-sm font-semibold text-gray-800 dark:text-white/90">
            <UserPlus className="h-4 w-4" strokeWidth={1.8} />
            {state?.aimagLabel ? "Нэмэлт засах эрх" : "Засах эрхтэй гишүүд"}
          </h4>
          <p className="mt-0.5 text-theme-xs text-gray-500 dark:text-gray-400">
            {state?.aimagLabel
              ? `${state.aimagLabel} — гишүүд бүгд засна. Аймгаас гаднах хүнд энд нэмж эрх олгоно.`
              : "Нийтлэлийн эзэн болон админ үргэлж засна. Бусад нь зөвхөн харна."}{" "}
            Эрх олгоход тухайн хүний Gmail хаягт шууд нээгдэнэ. Татах эрх зөвхөн эзэн, админд — бусад нь Google дээр орж засна.
          </p>

          <ul className="mt-2 flex flex-wrap gap-1.5">
            {editors.length === 0 && (
              <li className="text-theme-sm text-gray-400">Нэмэлт эрх олгоогүй.</li>
            )}
            {editors.map((editor) => (
              <li
                key={editor.uid}
                className="inline-flex items-center gap-1 rounded-full bg-accent-50 py-0.5 pl-2.5 pr-1 text-[13px] text-accent-700 dark:bg-accent-500/10 dark:text-accent-300"
              >
                {editor.name}
                {state?.canManage && (
                  <button
                    type="button"
                    aria-label={`${editor.name}-ийн эрхийг хасах`}
                    onClick={() => {
                      setEditors((prev) => prev.filter((item) => item.uid !== editor.uid));
                      setDirty(true);
                    }}
                    className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-accent-100 dark:hover:bg-accent-500/20"
                  >
                    <X className="h-3 w-3" strokeWidth={2} />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {state?.canManage && (
            <div className="mt-3">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Гишүүний нэрээр хайж нэмэх"
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90"
              />
              {matches.length > 0 && (
                <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-200 py-1 dark:border-white/10">
                  {matches.map((member) => (
                    <li key={member.uid}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditors((prev) => [...prev, member]);
                          setDirty(true);
                          setQuery("");
                        }}
                        className="w-full px-3 py-2 text-left text-theme-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                      >
                        {member.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {dirty && (
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy !== ""}
                    onClick={() => {
                      setEditors(state.editors);
                      setDirty(false);
                    }}
                    className={`${button} h-9 border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300`}
                  >
                    Болих
                  </button>
                  <button
                    type="button"
                    disabled={busy !== ""}
                    onClick={() =>
                      run("save", async () => {
                        const saved = await saveDocEditors(postId, path, editors.map((editor) => editor.uid));
                        setWarnings(saved.warnings ?? []);
                        await load();
                      })
                    }
                    className={`${button} h-9 bg-accent-600 text-white hover:bg-accent-700`}
                  >
                    {busy === "save" ? "Хадгалж байна..." : "Эрх хадгалах"}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {warnings.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg bg-warning-50 px-3 py-2 text-theme-xs text-warning-700 dark:bg-warning-500/10 dark:text-warning-400">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}

        {/* Засварын түүх — Google Drive-ийн хувилбарууд */}
        <section className="mt-6">
          <h4 className="flex items-center gap-1.5 text-theme-sm font-semibold text-gray-800 dark:text-white/90">
            <History className="h-4 w-4" strokeWidth={1.8} />
            Засварын түүх
          </h4>
          {!state && !error && <p className="mt-2 text-theme-sm text-gray-500">Ачаалж байна...</p>}
          {state && !state.opened && (
            <p className="mt-2 text-theme-sm text-gray-400">Одоогоор хэн ч засаагүй байна.</p>
          )}
          {state?.historyError && (
            <p className="mt-2 text-theme-sm text-warning-600 dark:text-warning-400">{state.historyError}</p>
          )}
          {state && state.history.length > 0 && (
            <ol className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-gray-100 dark:border-white/5">
              {state.history.map((revision, index) => (
                <li
                  key={revision.id}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 px-3 py-2 text-theme-sm last:border-0 dark:border-white/5"
                >
                  <span className="min-w-0 truncate text-gray-800 dark:text-white/90">
                    {revision.name}
                    {index === state.history.length - 1 && (
                      <span className="ml-1.5 text-theme-xs text-gray-400">(анхны хувилбар)</span>
                    )}
                  </span>
                  <time className="shrink-0 text-theme-xs text-gray-500 dark:text-gray-400">
                    {formatDateTime(revision.modifiedTime)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>,
    document.body
  );
}
