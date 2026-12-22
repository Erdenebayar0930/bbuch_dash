"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Clock,
  Download,
  Eye,
  FilePen,
  FilePlus2,
  FileText,
  Maximize2,
  MoreHorizontal,
  Music,
  Play,
  Pencil,
  Trash2,
  Undo2,
  Users,
  X,
} from "lucide-react";

import { useUser } from "@/app/(auth)/UserProvider";
import PostAvatar from "@/components/posts/PostAvatar";
import PostDocumentPanel from "@/components/posts/PostDocumentPanel";
import { isEditableDoc } from "@/lib/postDocuments";
import { addPostDoc, removePostDoc } from "@/lib/posts";
import VideoPlayer from "@/components/posts/VideoPlayer";
import { formatFileSize, formatPostPeriod, parseVideoLink, postDateKey } from "@/data/postOptions";
import type { Post } from "@/lib/posts";

type PostCardProps = {
  post: Post;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onOpenImage: (src: string) => void;
  /** Зөвшөөрөгчид — хүлээгдэж буй нийтлэл дээр «Зөвшөөрөх / Буцаах» */
  onApprove?: () => Promise<void>;
  onReject?: (note: string) => Promise<void>;
  /** Хавсралтын доор нэмэлт хэсэг — жишээ нь санал асуулга */
  footer?: React.ReactNode;
  /** Нийтлэлийн Word/Excel-ийг Google-ээр засах боломж (даалгаврын явцад false) */
  documents?: boolean;
  /** Word/Excel хавсралт нэмэх эрх (админ, эзэн, самбарын аймгийн гишүүн) — сервер ч шалгана */
  canAttachDocs?: boolean;
  /**
   * Хавсралтыг (PDF г.м.) татах эрх — эзэн, админ. Бусад нь зөвхөн нээж үзнэ.
   * Аудио/бичлэгийн тоглуулагчийн «Татах» товч хэнд ч харагдахгүй.
   */
  canDownload?: boolean;
  /** Хавсралт нэмэгдэх/устгагдахад шинэчлэгдсэн нийтлэл */
  onChanged?: (post: Post) => void;
  /**
   * `list` — YouTube-ийн жагсаалт шиг мөр: зүүн талд том зураг, баруунд нэр,
   * огноо. Бичсэн хүн харагдахгүй (Үгийн үйлчлэлийн самбарууд).
   */
  layout?: "card" | "list";
  /** Огнооны зөвхөн оныг харуулна (Гарын авлагын самбарууд) */
  yearOnly?: boolean;
};

/**
 * Тоглуулагчаас татуулахгүй — «Татах» товчийг нууж, баруун товчны цэсийг
 * («Хадгалах...») хаана. Хаягийг мэдэх хүн татаж чадна — бүрэн хамгаалалт биш.
 */
const noDownload = {
  controlsList: "nodownload",
  onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
} as const;

/** Нийтлэлийн огноо — `yearOnly` бол зөвхөн он (`2025`) */
function postDateLabel(post: Post, yearOnly: boolean): string {
  const date = formatPostPeriod(post.period || postDateKey(post.createdAt));
  return yearOnly && date ? `${date.slice(0, 4)} он` : date;
}

type DocActions = Pick<PostCardProps, "documents" | "canAttachDocs" | "canDownload" | "onChanged">;

/** Үүнээс урт бичвэрийг эхлээд хураангуйлж «Цааш унших» гаргана */
const COLLAPSE_AT = 220;

/**
 * Нийтлэлийн карт — бичсэн хүн, доор нь зураг/бичлэг, дараа нь бичвэр ба хавсралт.
 *
 * Карт нь торонд нарийн байдаг тул урт бичвэр, олон зурагтай нийтлэлийг
 * «Дэлгэрэнгүй» дарж бүтэн дэлгэцээр (`PostDetail`) уншина.
 */
export default function PostCard({
  post,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onOpenImage,
  onApprove,
  onReject,
  footer,
  documents = true,
  canAttachDocs,
  canDownload = true,
  onChanged,
  layout = "card",
  yearOnly = false,
}: PostCardProps) {
  const docActions: DocActions = { documents, canAttachDocs, canDownload, onChanged };
  const [detailOpen, setDetailOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  const review = async (run: () => Promise<void>) => {
    setReviewing(true);
    try {
      await run();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Алдаа гарлаа.");
    } finally {
      setReviewing(false);
    }
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const { body } = post;
  const long = body.length > COLLAPSE_AT;
  const shownBody = long ? `${body.slice(0, COLLAPSE_AT).trimEnd()}…` : body;
  const images = post.media.filter((item) => item.kind === "image").map((item) => item.url);
  /** Картад бүгд багтахгүй бол дэлгэрэнгүй харах хэрэгтэй */
  const truncated = long || images.length > 4;
  const videos = post.media.filter((item) => item.kind === "video");
  const embed = post.videoLink ? parseVideoLink(post.videoLink) : null;

  const menu = <>
        {(canEdit || canDelete) && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Нийтлэлийн үйлдэл"
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
            >
              <MoreHorizontal className="h-5 w-5" strokeWidth={1.8} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-10 z-10 w-44 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-white/10 dark:bg-gray-900">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-theme-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    <Pencil className="h-4 w-4" strokeWidth={1.8} />
                    Засах
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-theme-sm text-error-600 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                    Устгах
                  </button>
                )}
              </div>
            )}
          </div>
        )}
  </>;
  const reviewBlock = <>
      {post.status === "pending" && onApprove && onReject && (
        <div className="border-t border-gray-100 px-4 py-3 dark:border-white/5">
          {rejecting ? (
            <div className="flex flex-col gap-2">
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Буцаах шалтгаан (заавал биш)"
                maxLength={2000}
                rows={2}
                className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejecting(false)}
                  disabled={reviewing}
                  className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-theme-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
                >
                  Болих
                </button>
                <button
                  type="button"
                  onClick={() => review(() => onReject(note.trim()))}
                  disabled={reviewing}
                  className="h-9 rounded-lg bg-error-600 px-4 text-theme-sm font-medium text-white hover:bg-error-700 disabled:opacity-50"
                >
                  Буцаах
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejecting(true)}
                disabled={reviewing}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 text-theme-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
              >
                <Undo2 className="h-4 w-4" strokeWidth={1.8} />
                Буцаах
              </button>
              <button
                type="button"
                onClick={() => review(onApprove)}
                disabled={reviewing}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-success-600 px-4 text-theme-sm font-medium text-white hover:bg-success-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" strokeWidth={2} />
                Зөвшөөрөх
              </button>
            </div>
          )}
        </div>
      )}
  </>;
  const detail = <>
      {detailOpen && (
        <PostDetail
          post={post}
          onClose={() => setDetailOpen(false)}
          onOpenImage={onOpenImage}
          footer={footer}
          hideAuthor={layout === "list"}
          yearOnly={yearOnly}
          {...docActions}
        />
      )}
  </>;

  if (layout === "list") {
    return (
      <PostListRow
        post={post}
        menu={menu}
        yearOnly={yearOnly}
        onOpen={() => setDetailOpen(true)}
        after={
          <>
            <PostAttachments post={post} {...docActions} />
            {footer}
            {reviewBlock}
            {detail}
          </>
        }
      />
    );
  }

  return (
    <article className="surface font-reading flex h-full flex-col overflow-hidden">
      {post.status === "pending" && (
        <p className="flex items-center gap-2 bg-warning-50 px-4 py-2 text-theme-xs font-medium text-warning-700 dark:bg-warning-500/10 dark:text-warning-400">
          <Clock className="h-3.5 w-3.5" strokeWidth={2} />
          Зөвшөөрөл хүлээж байна — зөвшөөрөгдсөний дараа бүгдэд харагдана
        </p>
      )}
      {post.status === "rejected" && (
        <p className="bg-error-50 px-4 py-2 text-theme-xs text-error-700 dark:bg-error-500/10 dark:text-error-400">
          <span className="font-medium">Буцаасан.</span>
          {post.reviewNote ? ` ${post.reviewNote}` : " Засаад дахин илгээнэ үү."}
        </p>
      )}
      <header className="flex items-center gap-3 px-4 pt-4">
        <PostAvatar name={post.authorName} photoUrl={post.authorPhotoUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-gray-900 dark:text-white/90">
            {post.authorName}
          </p>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            {/* Огноо нь нийтэлсэн өдөр — цаг чухал биш */}
            {postDateLabel(post, yearOnly)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDetailOpen(true)}
          aria-label="Дэлгэрэнгүй — бүтэн дэлгэцээр"
          title="Дэлгэрэнгүй"
          className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
        >
          <Maximize2 className="h-4 w-4" strokeWidth={1.8} />
        </button>

        {menu}
      </header>

      {(embed || videos.length > 0 || images.length > 0) && (
        <div className="mt-3 flex flex-col gap-0.5">
          {embed && (
            <div className="relative aspect-video w-full bg-black">
              <iframe
                src={embed.embedUrl}
                title="Видео"
                loading="lazy"
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          )}

          {videos.map((video) => (
            <VideoPlayer key={video.path} url={video.url} path={video.path} />
          ))}

          {images.length > 0 && <ImageGrid images={images} onOpen={onOpenImage} />}
        </div>
      )}

      <PostAudios post={post} />

      {body && (
        <div className="px-4 pt-3">
          <p className="whitespace-pre-line break-words text-[15px] leading-7 text-gray-700 dark:text-gray-200">
            {shownBody}
          </p>
        </div>
      )}

      {truncated && (
        <div className="px-4 pt-1">
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className="text-[14px] font-semibold text-accent-600 hover:underline dark:text-accent-400"
          >
            Цааш унших
          </button>
        </div>
      )}

      <PostTags post={post} />
      <PostAttachments post={post} {...docActions} />

      {footer}

      {reviewBlock}

      <div className="flex-1 pb-4" />

      {detail}
    </article>
  );
}

/** Нийтлэлд тэмдэглэсэн нэрс */
function PostTags({ post }: { post: Post }) {
  if (post.tags.length === 0) return null;

  return (
    <div className="px-4 pt-3">
      <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-gray-500 dark:text-gray-400">
        <Users className="h-4 w-4" strokeWidth={1.8} />
        Нэрс ({post.tags.length})
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {post.tags.map((tag) => (
          <li
            key={tag.uid ?? `name:${tag.name}`}
            className={`rounded-full px-2.5 py-0.5 text-[13px] ${
              tag.uid
                ? "bg-accent-50 text-accent-700 dark:bg-accent-500/10 dark:text-accent-300"
                : "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-gray-300"
            }`}
          >
            {tag.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Хавсаргасан файлууд — дарахад татна. Word/Excel-ийг «Засах» товчоор
 * Google Docs/Sheets-ээр нээж засна, засах эрх ба түүх нь цонхонд (@see PostDocumentPanel).
 * Word/Excel-ийг зөвхөн баримт засах эрхтэй хүн нэмж, устгана.
 */
function PostAttachments({
  post,
  documents = true,
  canAttachDocs,
  canDownload = true,
  onChanged,
}: { post: Post } & DocActions) {
  const { user } = useUser();
  const [docPath, setDocPath] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const attachments = post.media.filter((item) => item.kind === "file");
  const canAdd = documents && !!canAttachDocs && !!onChanged && post.status !== "rejected" && !!user?.uid;
  if (attachments.length === 0 && !canAdd) return null;
  const openDoc = attachments.find((file) => file.path === docPath);

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user?.uid || !onChanged) return;
    if (!isEditableDoc(file.name)) {
      window.alert("Зөвхөн Word, Excel файл нэмнэ.");
      return;
    }
    setAdding(true);
    try {
      onChanged(await addPostDoc(user.uid, post.id, file));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Файл нэмэхэд алдаа гарлаа.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <ul className="flex flex-col gap-2 px-4 pt-3">
      {openDoc && (
        <PostDocumentPanel
          postId={post.id}
          path={openDoc.path}
          name={openDoc.name || "Баримт"}
          onClose={() => setDocPath(null)}
          onRemove={
            onChanged
              ? async () => {
                  onChanged(await removePostDoc(post.id, openDoc.path));
                  setDocPath(null);
                }
              : undefined
          }
        />
      )}
      {attachments.map((file) => {
        const name = file.name || "Файл";
        const ext = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase() ?? "ФАЙЛ";
        // Зөвшөөрөгдөөгүй нийтлэлийн хавсралтыг Google руу гаргахгүй
        const editable = documents && isEditableDoc(name) && post.status !== "rejected";
        return (
          <li key={file.path} className="flex items-stretch gap-2">
            {editable && (
              <button
                type="button"
                onClick={() => setDocPath(file.path)}
                title="Google Docs/Sheets-ээр нээж засах, засварын түүх"
                className="order-last flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-accent-200 bg-accent-50 px-3 text-[12px] font-semibold text-accent-700 transition-colors hover:bg-accent-100 dark:border-accent-500/30 dark:bg-accent-500/10 dark:text-accent-300 dark:hover:bg-accent-500/20"
              >
                <FilePen className="h-4 w-4" strokeWidth={1.8} />
                Засах
              </button>
            )}
            <a
              href={file.url}
              download={canDownload ? name : undefined}
              target="_blank"
              rel="noopener noreferrer"
              title={
                editable
                  ? "Google дээр нээж засах (татах эрх зөвхөн эзэн, админд)"
                  : canDownload
                    ? "Анхны файлыг татах"
                    : "Нээж үзэх"
              }
              onClick={(event) => {
                // Word/Excel-ийг шууд татуулахгүй — цонхонд эрхийг шалгаж татна
                if (!editable) return;
                event.preventDefault();
                setDocPath(file.path);
              }}
              className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 transition-colors hover:border-accent-300 hover:bg-accent-50/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-accent-500/40 dark:hover:bg-accent-500/10"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-50 text-accent-600 dark:bg-accent-500/10 dark:text-accent-400">
                <FileText className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium text-gray-800 dark:text-white/90">
                  {name}
                </span>
                <span className="text-[12px] text-gray-500 dark:text-gray-400">
                  {ext}
                  {file.size ? ` · ${formatFileSize(file.size)}` : ""}
                </span>
              </span>
              {canDownload ? (
                <Download
                  className="h-4 w-4 shrink-0 text-gray-400 transition-colors group-hover:text-accent-600 dark:group-hover:text-accent-400"
                  strokeWidth={2}
                />
              ) : (
                <Eye
                  className="h-4 w-4 shrink-0 text-gray-400 transition-colors group-hover:text-accent-600 dark:group-hover:text-accent-400"
                  strokeWidth={2}
                />
              )}
            </a>
          </li>
        );
      })}
      {canAdd && (
        <li>
          <input
            ref={fileInput}
            type="file"
            accept=".doc,.docx,.xls,.xlsx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={pick}
            className="hidden"
          />
          <button
            type="button"
            disabled={adding}
            onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-accent-300 px-3 py-2 text-[13px] font-medium text-accent-700 transition-colors hover:bg-accent-50 disabled:opacity-50 dark:border-accent-500/40 dark:text-accent-300 dark:hover:bg-accent-500/10"
          >
            <FilePlus2 className="h-4 w-4" strokeWidth={1.8} />
            {adding ? "Нэмж байна..." : "Word/Excel нэмэх"}
          </button>
        </li>
      )}
    </ul>
  );
}

type PostDetailProps = DocActions & {
  post: Post;
  onClose: () => void;
  onOpenImage: (src: string) => void;
  footer?: React.ReactNode;
  /** Бичсэн хүний оронд нийтлэлийн нэрийг толгойд харуулна */
  hideAuthor?: boolean;
  yearOnly?: boolean;
};

/**
 * Нийтлэлийг бүтэн дэлгэцээр — бичвэр бүтнээрээ, зураг бүгд том.
 *
 * `body`-д portal хийнэ: карт `overflow-hidden`, эсвэл өөр цонх (Modal) дотор
 * байж болох тул дотор нь `fixed` давхарга зөв харагдахгүй. Зургийг дарахад
 * ImageViewer (илүү өндөр z) дээр нь нээгдэнэ.
 */
function PostDetail({
  post,
  onClose,
  onOpenImage,
  footer,
  hideAuthor = false,
  yearOnly = false,
  ...docActions
}: PostDetailProps) {
  const images = post.media.filter((item) => item.kind === "image").map((item) => item.url);
  const videos = post.media.filter((item) => item.kind === "video");
  const embed = post.videoLink ? parseVideoLink(post.videoLink) : null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    // Өмнөх утгыг сэргээнэ — өөр цонх (Modal) нээлттэй байж болно
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${hideAuthor ? postTitle(post) : post.authorName} — нийтлэл`}
      className="font-reading fixed inset-0 z-99999 overflow-y-auto bg-white dark:bg-gray-950"
    >
      <div className="sticky top-0 z-10 border-b border-gray-100 pt-[env(safe-area-inset-top)] bg-white/90 backdrop-blur dark:border-white/5 dark:bg-gray-950/90">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          {!hideAuthor && <PostAvatar name={post.authorName} photoUrl={post.authorPhotoUrl} />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-gray-900 dark:text-white/90">
              {hideAuthor ? postTitle(post) : post.authorName}
            </p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400">
              {postDateLabel(post, yearOnly)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-5xl flex-col gap-4 pb-12 pt-4 sm:px-6">
        {embed && (
          <div className="relative aspect-video w-full bg-black sm:overflow-hidden sm:rounded-xl">
            <iframe
              src={embed.embedUrl}
              title="Видео"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
        )}

        {videos.map((video) => (
          <div key={video.path} className="sm:overflow-hidden sm:rounded-xl">
            <VideoPlayer url={video.url} path={video.path} />
          </div>
        ))}

        <div className="mx-auto w-full max-w-3xl">
          <PostAudios post={post} large />
        </div>

        {post.body && (
          <p className="mx-auto w-full max-w-3xl whitespace-pre-line break-words px-4 text-[17px] leading-8 text-gray-800 sm:px-0 dark:text-gray-100">
            {post.body}
          </p>
        )}

        {/* Зураг бүгд — бүтэн өргөнөөр, тайрахгүй */}
        {images.length > 0 && (
          <div className={`grid gap-2 ${images.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {images.map((src, index) => (
              <button
                key={`${src}-${index}`}
                type="button"
                onClick={() => onOpenImage(src)}
                aria-label={`Зураг ${index + 1}-ийг томоор харах`}
                className="block overflow-hidden bg-gray-100 sm:rounded-xl dark:bg-white/5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- Storage URL */}
                <img
                  src={src}
                  alt=""
                  loading="lazy"
                  className="mx-auto max-h-[80vh] w-full object-contain"
                />
              </button>
            ))}
          </div>
        )}

        <div className="mx-auto w-full max-w-3xl">
          <PostTags post={post} />
          <PostAttachments post={post} {...docActions} />
          {footer}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Зургийн тор (16:9 хүрээнд): 1 → бүтэн, 2 → хоёр багана, 3 → нэг том + хоёр, 4+ → 2×2 ба «+N». */
function ImageGrid({ images, onOpen }: { images: string[]; onOpen: (src: string) => void }) {
  const shown = images.slice(0, 4);
  const extra = images.length - shown.length;

  const cell = (index: number) => {
    if (shown.length === 1) return "col-span-2 row-span-2";
    if (shown.length === 2) return "row-span-2";
    if (shown.length === 3 && index === 0) return "row-span-2";
    return "";
  };

  return (
    <div className="grid aspect-video grid-cols-2 grid-rows-2 gap-0.5 bg-gray-100 dark:bg-white/5">
      {shown.map((src, index) => (
        <button
          key={`${src}-${index}`}
          type="button"
          onClick={() => onOpen(src)}
          aria-label={`Зураг ${index + 1}-ийг томоор харах`}
          className={`relative block overflow-hidden ${cell(index)}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Firebase Storage URL */}
          <img
            src={src}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          />
          {extra > 0 && index === shown.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-semibold text-white">
              +{extra}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** MP3-ууд — нүүр зураг, нэр, тоглуулагч. `large` — дэлгэрэнгүй цонхонд. */
function PostAudios({ post, large = false }: { post: Post; large?: boolean }) {
  const audios = post.media.filter((item) => item.kind === "audio");
  if (audios.length === 0) return null;

  return (
    <ul className={`flex flex-col gap-2 ${large ? "px-4 sm:px-0" : "px-4 pt-3"}`}>
      {audios.map((audio) => (
        <li
          key={audio.path}
          className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-2.5 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <span
            className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-warning-50 text-warning-500 dark:bg-warning-500/10 ${
              large ? "h-24 w-24" : "h-16 w-16"
            }`}
          >
            {audio.cover ? (
              /* eslint-disable-next-line @next/next/no-img-element -- Storage URL */
              <img src={audio.cover.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <Music className={large ? "h-9 w-9" : "h-7 w-7"} strokeWidth={1.6} />
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span
              className={`truncate font-semibold text-gray-900 dark:text-white/90 ${large ? "text-[16px]" : "text-[14px]"}`}
              title={audio.name}
            >
              {audio.name || "Аудио"}
            </span>
            <audio controls {...noDownload} preload="metadata" src={audio.url} className="h-9 w-full" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Нийтлэлийн нэр — аудиогийн нэр, эс бөгөөс бичвэрийн эхний мөр, эс бөгөөс файлын нэр */
function postTitle(post: Post): string {
  const audio = post.media.find((item) => item.kind === "audio" && item.name);
  if (audio?.name) return audio.name;
  const firstLine = post.body.split("\n").find((line) => line.trim())?.trim();
  if (firstLine) return firstLine;
  return post.media.find((item) => item.kind === "file")?.name ?? "Нийтлэл";
}

/** YouTube-ийн нүүр зураг — `.../embed/<id>` холбоосоос */
const youtubeThumb = (embedUrl: string) => {
  const id = /\/embed\/([A-Za-z0-9_-]{6,})/.exec(embedUrl)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
};

/** Жагсаалтын мөрийн зураг — аудиогийн нүүр, зураг, бичлэгийн эхний кадр, YouTube */
function PostThumb({ post }: { post: Post }) {
  const audio = post.media.find((item) => item.kind === "audio");
  const image = post.media.find((item) => item.kind === "image");
  const video = post.media.find((item) => item.kind === "video");
  const embed = post.videoLink ? parseVideoLink(post.videoLink) : null;
  const still = audio?.cover?.url ?? image?.url ?? (embed?.provider === "youtube" ? youtubeThumb(embed.embedUrl) : null);

  if (still) {
    // Зураг бүтнээрээ (тайрахгүй) — дөрвөлжин нүүр зургийн хоёр талыг бүдэг дэвсгэр дүүргэнэ
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- Storage/YouTube URL */}
        <img src={still} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
        {/* eslint-disable-next-line @next/next/no-img-element -- Storage/YouTube URL */}
        <img src={still} alt="" loading="lazy" className="relative h-full w-full object-contain" />
      </>
    );
  }
  if (video) {
    // Эхний секундын кадр — бүтэн бичлэгийг татахгүй
    return <video src={`${video.url}#t=1`} muted preload="metadata" className="h-full w-full object-cover" />;
  }
  const Icon = audio ? Music : FileText;
  return (
    <span className="flex h-full w-full items-center justify-center text-gray-400 dark:text-gray-500">
      <Icon className="h-10 w-10" strokeWidth={1.5} />
    </span>
  );
}

type PostListRowProps = {
  post: Post;
  menu: React.ReactNode;
  yearOnly?: boolean;
  onOpen: () => void;
  /** Мөрийн доор — хавсралт, зөвшөөрөл, дэлгэрэнгүй цонх */
  after: React.ReactNode;
};

/**
 * YouTube-ийн жагсаалт шиг мөр — зүүн талд 16:9 зураг, баруунд нэр, огноо,
 * товч тайлбар. Бичсэн хүн харагдахгүй. Зураг/нэр дээр дарахад бүтэн
 * дэлгэцээр нээгдэнэ; MP3-ийг мөрөн дээрээ шууд сонсоно.
 */
function PostListRow({ post, menu, yearOnly = false, onOpen, after }: PostListRowProps) {
  const title = postTitle(post);
  const body = post.body.trim();
  // Нэр нь бичвэрийн эхний мөр бол тайлбарт давтахгүй
  const description = body.startsWith(title) ? body.slice(title.length).trim() : body;
  const audios = post.media.filter((item) => item.kind === "audio");
  const videoCount = post.media.filter((item) => item.kind === "video").length + (post.videoLink ? 1 : 0);
  const badge =
    audios.length > 0
      ? `MP3${audios.length > 1 ? ` · ${audios.length}` : ""}`
      : videoCount > 0
        ? `Бичлэг${videoCount > 1 ? ` · ${videoCount}` : ""}`
        : null;

  return (
    <article className="surface font-reading flex flex-col overflow-hidden">
      {post.status === "pending" && (
        <p className="flex items-center gap-2 bg-warning-50 px-4 py-2 text-theme-xs font-medium text-warning-700 dark:bg-warning-500/10 dark:text-warning-400">
          <Clock className="h-3.5 w-3.5" strokeWidth={2} />
          Зөвшөөрөл хүлээж байна — зөвшөөрөгдсөний дараа бүгдэд харагдана
        </p>
      )}
      {post.status === "rejected" && (
        <p className="bg-error-50 px-4 py-2 text-theme-xs text-error-700 dark:bg-error-500/10 dark:text-error-400">
          <span className="font-medium">Буцаасан.</span>
          {post.reviewNote ? ` ${post.reviewNote}` : " Засаад дахин илгээнэ үү."}
        </p>
      )}

      <div className="flex gap-3 p-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${title} — нээх`}
          className="group relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-gray-100 sm:w-64 dark:bg-white/5"
        >
          <PostThumb post={post} />
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
            <Play className="h-10 w-10 fill-white text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100" strokeWidth={1.5} />
          </span>
          {badge && (
            <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              {badge}
            </span>
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start gap-1">
            <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
              <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-gray-900 hover:text-accent-600 sm:text-[16px] dark:text-white/90 dark:hover:text-accent-400">
                {title}
              </h3>
            </button>
            <span className="-mr-1 -mt-1">{menu}</span>
          </div>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            {postDateLabel(post, yearOnly)}
            {post.isPublic && " · Бүх хүнд"}
          </p>
          {description && (
            <p className="line-clamp-2 whitespace-pre-line text-[13px] leading-5 text-gray-600 dark:text-gray-300">
              {description}
            </p>
          )}
        </div>
      </div>

      {/* Тоглуулагч зурагны доор бүтэн өргөнөөр — утсан дээр гүйлгэгч нь урт байна */}
      {audios.length > 0 && (
        <div className="flex flex-col gap-2 px-3 pb-3">
          {audios.map((audio) => (
            <div key={audio.path} className="flex flex-col gap-1">
              {audios.length > 1 && (
                <span className="truncate text-[13px] font-medium text-gray-700 dark:text-gray-300">
                  {audio.name || "Аудио"}
                </span>
              )}
              <audio
                controls
                {...noDownload}
                preload="metadata"
                src={audio.url}
                title={audio.name}
                className="h-10 w-full"
              />
            </div>
          ))}
        </div>
      )}

      {after}
      <div className="pb-1" />
    </article>
  );
}
