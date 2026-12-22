"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Eye, FileText, ImagePlus, Link2, Music, Paperclip, Video, X } from "lucide-react";

import {
  MAX_POST_AUDIO_BYTES,
  MAX_POST_FILE_BYTES,
  MAX_POST_FILE_NAME,
  MAX_POST_IMAGE_BYTES,
  MAX_POST_LENGTH,
  MAX_POST_LINK_LENGTH,
  MAX_POST_MEDIA,
  MAX_POST_VIDEO_BYTES,
  POST_AUDIO_ACCEPT,
  POST_AUDIO_TYPES,
  POST_FILE_ACCEPT,
  POST_FILE_TYPES,
  POST_PERIOD_MIN_YEAR,
  formatFileSize,
  todayKey,
  parseVideoLink,
  type PostTag,
} from "@/data/postOptions";
import { readAudioTags } from "@/lib/audioTags";
import type { PostInput, PostMedia } from "@/lib/posts";
import {
  DEFAULT_VIDEO_QUALITY,
  VIDEO_QUALITIES,
  compressVideo,
  type CompressJob,
  type VideoQuality,
} from "@/lib/videoCompress";
import DateInput from "@/components/form/DateInput";
import PostTagPicker from "@/components/posts/PostTagPicker";

/** Шахахаас ӨМНӨХ эх бичлэгийн дээд хэмжээ — шахсаны дараа MAX_POST_VIDEO_BYTES шалгана */
const MAX_SOURCE_VIDEO_BYTES = 8 * 1024 * 1024 * 1024;

/** Компьютер дээр шахагдаж буй / шахагдсан бичлэг (@see lib/videoCompress.ts) */
type VideoItem = {
  id: number;
  source: File;
  quality: VideoQuality;
  /** Шахсан үр дүн; шахаж байх үед null */
  output: File | null;
  /** 0–1, шахаж байх үед */
  progress: number | null;
  error: string | null;
};

let nextVideoId = 1;

/** Шинээр оруулж буй аудио (MP3) — нэр, нүүр зурагтай */
type AudioItem = {
  id: number;
  file: File;
  title: string;
  cover: File | null;
  /** Нүүр зургийн урьдчилан харах blob URL */
  coverUrl: string | null;
};

let nextAudioId = 1;

/** MP3 нэрээс өргөтгөлийг хасна — «Номлол 12.mp3» → «Номлол 12» */
const baseName = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, "");

const isAudio = (file: File) => POST_AUDIO_TYPES.includes(file.type);

/** Зарим утас/хөтөч Office файлын төрлийг хоосон өгдөг — өргөтгөлөөр нь нөхнө */
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  mp3: "audio/mpeg",
};

function withKnownType(file: File): File {
  if (file.type) return file;
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  const type = TYPE_BY_EXTENSION[ext];
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

const isDocument = (file: File) => POST_FILE_TYPES.includes(file.type);

/** Хавсралтын тэмдэг дээрх товч нэр — «PDF», «DOCX» */
const extensionLabel = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase() ?? "ФАЙЛ";

type PostComposerProps = {
  initialBody?: string;
  initialVideoLink?: string;
  /** `YYYY-MM-DD` — нийтлэлийн огноо; хоосон бол өнөөдөр */
  initialPeriod?: string;
  initialMedia?: PostMedia[];
  /** Нэр цохох талбар гаргах эсэх (@see TAGGABLE_BOARDS) */
  tagging?: boolean;
  initialTags?: PostTag[];
  /**
   * Аймгийн самбар бол тэр аймгийн нэр — «Зөвхөн аймагт / Бүх хүнд» сонголт
   * гаргана (@see RESTRICTED_BOARDS). Хоосон бол сонголт гарахгүй.
   */
  audienceAimag?: string;
  initialPublic?: boolean;
  /**
   * Бичлэгийг байршуулахаас өмнө компьютер дээр нь шахах эсэх — хэрэглэгч
   * чанараа сонгоно (@see VIDEO_COMPRESS_BOARDS).
   */
  compressVideos?: boolean;
  /** Маягт доторх нэмэлт хэсэг (жишээ нь санал асуулга) — бичвэрийн доор */
  extra?: React.ReactNode;
  /** Нэмэлт хэсэг бөглөгдсөн бол бичвэр/файлгүй ч илгээж болно */
  extraReady?: boolean;
  /** Нэмэлт хэсэг алдаатай бол илгээхгүй */
  extraInvalid?: boolean;
  /** Амжилттай илгээсний дараа нэмэлт хэсгийг цэвэрлэх */
  onReset?: () => void;
  placeholder?: string;
  submitLabel: string;
  /** Засвар үед «Болих» товч гаргана */
  onCancel?: () => void;
  /** Амжилттай бол true — маягт цэвэрлэгдэнэ */
  onSubmit: (input: PostInput) => Promise<boolean>;
};

const fieldClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3.5 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden focus:ring-3 focus:ring-accent-500/10 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90 dark:placeholder:text-white/30";

const toolClass =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-theme-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-white/5";

/** Нийтлэл бичих / засах хэсэг — бичвэр, зураг, видео файл, видео холбоос. */
export default function PostComposer({
  initialBody = "",
  initialVideoLink = "",
  initialPeriod = "",
  initialMedia = [],
  tagging = false,
  initialTags = [],
  audienceAimag = "",
  initialPublic = false,
  compressVideos = false,
  extra,
  extraReady = false,
  extraInvalid = false,
  onReset,
  placeholder,
  submitLabel,
  onCancel,
  onSubmit,
}: PostComposerProps) {
  const [body, setBody] = useState(initialBody);
  const [videoLink, setVideoLink] = useState(initialVideoLink);
  const [showLink, setShowLink] = useState(!!initialVideoLink);
  // Огноо — анхдагчаар өнөөдөр; хуучин мэдээлэл бол хэрэглэгч сольж өгнө.
  // Хуучин `YYYY-MM` утгыг тухайн сарын 1-ний өдөр гэж харуулна.
  const [periodDay, setPeriodDay] = useState(
    initialPeriod.length === 7 ? `${initialPeriod}-01` : initialPeriod || todayKey()
  );
  const [keep, setKeep] = useState<PostMedia[]>(initialMedia);
  const [tags, setTags] = useState<PostTag[]>(initialTags);
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  /** Нүүр зураг сонгож буй аудиогийн id */
  const coverTarget = useRef<number | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const [videos, setVideos] = useState<VideoItem[]>([]);
  /** Явагдаж буй шахалтууд — бичлэгийн id-аар; хасах/чанар солиход зогсооно */
  const jobs = useRef(new Map<number, CompressJob>());
  useEffect(() => {
    const running = jobs.current;
    return () => running.forEach((job) => job.cancel());
  }, []);

  const patchVideo = (id: number, patch: Partial<VideoItem>) =>
    setVideos((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  /** Сонгосон чанараар (дахин) шахна — өмнөх шахалт байвал зогсооно */
  const startCompression = (id: number, source: File, quality: VideoQuality) => {
    jobs.current.get(id)?.cancel();
    const job = compressVideo(source, quality, (fraction) => patchVideo(id, { progress: fraction }));
    jobs.current.set(id, job);
    patchVideo(id, { quality, output: null, progress: quality === "original" ? null : 0, error: null });

    job.result.then(
      (output) => {
        if (jobs.current.get(id) !== job) return;
        jobs.current.delete(id);
        patchVideo(id, { output, progress: null });
      },
      (cause) => {
        if (jobs.current.get(id) !== job) return;
        jobs.current.delete(id);
        patchVideo(id, {
          progress: null,
          error: cause instanceof Error ? cause.message : "Бичлэг шахахад алдаа гарлаа.",
        });
      }
    );
  };

  const removeVideo = (id: number) => {
    jobs.current.get(id)?.cancel();
    jobs.current.delete(id);
    setVideos((prev) => prev.filter((item) => item.id !== id));
  };

  const [audios, setAudios] = useState<AudioItem[]>([]);
  /** Нүүр зургийн blob URL-ууд — хаагдахад чөлөөлнө */
  const coverUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = coverUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const coverUrlOf = (file: File) => {
    const url = URL.createObjectURL(file);
    coverUrls.current.add(url);
    return url;
  };
  const dropCoverUrl = (url: string | null) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    coverUrls.current.delete(url);
  };

  const patchAudio = (id: number, patch: Partial<AudioItem>) =>
    setAudios((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const setAudioCover = (id: number, cover: File | null) =>
    setAudios((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        dropCoverUrl(item.coverUrl);
        return { ...item, cover, coverUrl: cover ? coverUrlOf(cover) : null };
      })
    );

  const removeAudio = (id: number) =>
    setAudios((prev) => {
      dropCoverUrl(prev.find((item) => item.id === id)?.coverUrl ?? null);
      return prev.filter((item) => item.id !== id);
    });

  /** MP3 нэмнэ — файлд хадгалагдсан нэр, нүүр зураг байвал урьдчилж бөглөнө */
  const addAudios = (picked: File[]) => {
    const items: AudioItem[] = picked.map((file) => ({
      id: nextAudioId++,
      file,
      title: baseName(file.name),
      cover: null,
      coverUrl: null,
    }));
    setAudios((prev) => [...prev, ...items]);

    for (const item of items) {
      void readAudioTags(item.file).then(({ title, cover }) => {
        setAudios((prev) =>
          prev.map((current) => {
            if (current.id !== item.id) return current;
            const next = { ...current };
            // Хэрэглэгч өөрөө өөрчлөөгүй бол л сольно
            if (title && current.title === item.title) next.title = title;
            if (cover && !current.cover && cover.size <= MAX_POST_IMAGE_BYTES) {
              next.cover = cover;
              next.coverUrl = coverUrlOf(cover);
            }
            return next;
          })
        );
      });
    }
  };

  const pickCover = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const id = coverTarget.current;
    if (!file || id === null) return;
    if (!file.type.startsWith("image/")) return setError("Нүүр зурагт зөвхөн зураг сонгоно.");
    if (file.size > MAX_POST_IMAGE_BYTES) return setError("Нүүр зураг 10MB хүртэл байна.");
    setError(null);
    setAudioCover(id, file);
  };

  const compressing = videos.some((item) => item.progress !== null);
  /** Шахсан ч 200MB-аас хэтэрсэн, эсвэл алдаатай бичлэг */
  const videoProblem = videos.some(
    (item) => item.error || (item.output && item.output.size > MAX_POST_VIDEO_BYTES)
  );

  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 480)}px`;
  }, [body]);

  const total = keep.length + files.length + videos.length + audios.length;
  /** Аудио бүр нэртэй байна */
  const audioUntitled =
    audios.some((item) => !item.title.trim()) ||
    keep.some((item) => item.kind === "audio" && !item.name?.trim());
  const linkTrimmed = videoLink.trim();
  const linkInvalid = linkTrimmed.length > 0 && !parseVideoLink(linkTrimmed);

  // Ирээдүйн өдөр сонгогдохгүй (Улаанбаатарын өнөөдөр — сервертэй ижил)
  const today = todayKey();
  const period = periodDay;
  const periodIncomplete = !period || period > today || period < `${POST_PERIOD_MIN_YEAR}-01-01`;

  const pickFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const all = Array.from(event.target.files ?? []).map(withKnownType);
    event.target.value = "";
    if (all.length === 0) return;

    // MP3 нь нэр, нүүр зурагтай тусдаа жагсаалтад орно
    const sounds = all.filter(isAudio);
    let room = MAX_POST_MEDIA - total;
    if (sounds.length > 0) {
      const allowed = sounds.filter((file) => file.size <= MAX_POST_AUDIO_BYTES);
      const added = allowed.slice(0, Math.max(0, room));
      setError(
        allowed.length < sounds.length
          ? "MP3 200MB хүртэл байна."
          : added.length < allowed.length
            ? `Хамгийн ихдээ ${MAX_POST_MEDIA} файл оруулна.`
            : null
      );
      addAudios(added);
      room -= added.length;
    }
    const rest = all.filter((file) => !isAudio(file));
    if (rest.length === 0) return;

    // Шахах горимд бичлэг тусдаа жагсаалтад орж, компьютер дээр шахагдана
    if (compressVideos) {
      const sources = rest.filter((file) => file.type.startsWith("video/"));
      if (sources.length > 0) {
        const allowed = sources.filter((file) => file.size <= MAX_SOURCE_VIDEO_BYTES);
        const added = allowed.slice(0, Math.max(0, room));
        room -= added.length;
        setError(
          allowed.length < sources.length
            ? "Бичлэг 8GB хүртэл байна."
            : added.length < allowed.length
              ? `Хамгийн ихдээ ${MAX_POST_MEDIA} файл оруулна.`
              : null
        );
        const items = added.map((source) => ({
          id: nextVideoId++,
          source,
          quality: DEFAULT_VIDEO_QUALITY,
          output: null,
          progress: 0,
          error: null,
        }));
        setVideos((prev) => [...prev, ...items]);
        items.forEach((item) => startCompression(item.id, item.source, item.quality));
      }
    }
    const picked = compressVideos ? rest.filter((file) => !file.type.startsWith("video/")) : rest;
    if (picked.length === 0) return;

    const valid = picked.filter((file) =>
      file.type.startsWith("image/")
        ? file.size <= MAX_POST_IMAGE_BYTES
        : file.type.startsWith("video/")
          ? file.size <= MAX_POST_VIDEO_BYTES
          : isDocument(file) && file.size <= MAX_POST_FILE_BYTES
    );

    if (valid.length < picked.length) {
      setError("Зураг 10MB, видео 200MB, MP3 200MB, PDF/Word/Excel/PowerPoint файл 25MB хүртэл байна.");
    } else if (valid.length > room) {
      setError(`Хамгийн ихдээ ${MAX_POST_MEDIA} файл оруулна.`);
    } else {
      setError(null);
    }

    setFiles((prev) => [...prev, ...valid.slice(0, Math.max(0, room))]);
  };

  const canSubmit =
    !busy &&
    !compressing &&
    !videoProblem &&
    !audioUntitled &&
    !linkInvalid &&
    !periodIncomplete &&
    !extraInvalid &&
    (body.trim().length > 0 ||
      total > 0 ||
      linkTrimmed.length > 0 ||
      (tagging && tags.length > 0) ||
      extraReady);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;

    setBusy(true);
    setError(null);
    setProgress(files.length + videos.length + audios.length > 0 ? 0 : null);

    try {
      const ok = await onSubmit({
        body: body.trim(),
        videoLink: linkTrimmed,
        period,
        tags: tagging ? tags : [],
        isPublic: !!audienceAimag && isPublic,
        keep,
        files: [...files, ...videos.map((item) => item.output ?? item.source)],
        audios: audios.map((item) => ({ file: item.file, title: item.title.trim(), cover: item.cover })),
        onProgress: setProgress,
      });
      if (ok && !onCancel) {
        setBody("");
        setVideoLink("");
        setShowLink(false);
        setPeriodDay(todayKey());
        setKeep([]);
        setTags([]);
        setIsPublic(false);
        onReset?.();
        setFiles([]);
        setVideos([]);
        audios.forEach((item) => dropCoverUrl(item.coverUrl));
        setAudios([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нийтлэхэд алдаа гарлаа.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // Баримтууд нь зураг шиг жижиг дүрс биш, нэр хэмжээтэй мөр болж харагдана
  const docs = [
    ...keep
      .filter((item) => item.kind === "file")
      .map((item) => ({
        key: item.path,
        name: item.name ?? "Файл",
        size: item.size ?? 0,
        remove: () => setKeep((prev) => prev.filter((other) => other.path !== item.path)),
      })),
    ...files
      .map((file, index) => ({ file, index }))
      .filter(({ file }) => isDocument(file))
      .map(({ file, index }) => ({
        key: `${file.name}-${index}`,
        name: file.name,
        size: file.size,
        remove: () => setFiles((prev) => prev.filter((_, i) => i !== index)),
      })),
  ];

  const thumbs = [
    ...keep.filter((item) => item.kind === "image" || item.kind === "video").map((item) => ({
      key: item.path,
      src: item.url,
      video: item.kind === "video",
      remove: () => setKeep((prev) => prev.filter((other) => other.path !== item.path)),
    })),
    ...files
      .map((file, index) => ({ file, index }))
      .filter(({ file }) => !isDocument(file))
      .map(({ file, index }) => ({
        key: `${file.name}-${index}`,
        src: previews[index],
        video: file.type.startsWith("video/"),
        remove: () => setFiles((prev) => prev.filter((_, i) => i !== index)),
      })),
  ];

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <textarea
        ref={textarea}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={placeholder ?? (tagging ? "Тушаал, онцлогийг бичнэ үү" : "Юу хуваалцах вэ?")}
        maxLength={MAX_POST_LENGTH}
        rows={3}
        className={`${fieldClass} font-reading min-h-[88px] resize-none py-3 text-[15px] leading-7`}
      />

      {tagging && <PostTagPicker value={tags} onChange={setTags} disabled={busy} />}

      {extra}

      {showLink && (
        <div className="flex flex-col gap-1">
          <input
            type="url"
            value={videoLink}
            onChange={(event) => setVideoLink(event.target.value)}
            placeholder="YouTube эсвэл Facebook видеоны холбоос"
            maxLength={MAX_POST_LINK_LENGTH}
            className={`${fieldClass} h-10`}
          />
          {linkInvalid && (
            <span className="text-theme-xs text-error-600 dark:text-error-400">
              Зөвхөн YouTube эсвэл Facebook видеоны холбоос оруулна.
            </span>
          )}
        </div>
      )}

      <label className="flex flex-wrap items-center gap-2">
        <CalendarDays className="h-5 w-5 text-warning-500" strokeWidth={1.8} />
        <span className="text-theme-sm text-gray-600 dark:text-gray-300">Огноо:</span>
        <DateInput
          value={periodDay}
          min={`${POST_PERIOD_MIN_YEAR}-01-01`}
          max={today}
          required
          onChange={(event) => setPeriodDay(event.target.value)}
          className={`${fieldClass} h-10 w-auto`}
        />
        {period !== today && !periodIncomplete && (
          <span className="text-theme-xs text-gray-400">Нийтлэл энэ өдрийнхөө байранд эрэмбэлэгдэнэ</span>
        )}
      </label>

      {audienceAimag && (
        <div className="flex flex-wrap items-center gap-2">
          <Eye className="h-5 w-5 text-accent-500" strokeWidth={1.8} />
          <span className="text-theme-sm text-gray-600 dark:text-gray-300">Хэнд харагдах:</span>
          <div role="radiogroup" className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-white/10">
            {[
              { value: false, label: `Зөвхөн ${audienceAimag}` },
              { value: true, label: "Бүх хүнд" },
            ].map((option) => (
              <button
                key={String(option.value)}
                type="button"
                role="radio"
                aria-checked={isPublic === option.value}
                onClick={() => setIsPublic(option.value)}
                className={`rounded-md px-3 py-1.5 text-theme-sm font-medium transition-colors ${
                  isPublic === option.value
                    ? "bg-accent-500 text-white"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {thumbs.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {thumbs.map((thumb) => (
            <li key={thumb.key} className="relative">
              {thumb.video ? (
                <video
                  src={thumb.src}
                  muted
                  preload="metadata"
                  className="h-20 w-20 rounded-lg border border-gray-200 bg-black object-cover dark:border-white/10"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element -- Storage/түр blob URL */
                <img
                  src={thumb.src}
                  alt=""
                  className="h-20 w-20 rounded-lg border border-gray-200 object-cover dark:border-white/10"
                />
              )}
              {thumb.video && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <Video className="h-6 w-6 text-white drop-shadow" strokeWidth={1.8} />
                </span>
              )}
              <button
                type="button"
                onClick={thumb.remove}
                disabled={busy}
                aria-label="Файлыг хасах"
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-gray-900/80 text-white transition-colors hover:bg-gray-900"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {videos.length > 0 && (
        <ul className="flex flex-col gap-2">
          {videos.map((item) => {
            const tooBig = !!item.output && item.output.size > MAX_POST_VIDEO_BYTES;
            return (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-error-50 text-error-500 dark:bg-error-500/10">
                    <Video className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-reading block truncate text-theme-sm font-medium text-gray-800 dark:text-white/90">
                      {item.source.name}
                    </span>
                    <span className="text-theme-xs text-gray-500 dark:text-gray-400">
                      {formatFileSize(item.source.size)}
                      {item.output && item.output !== item.source && (
                        <span className={tooBig ? "text-error-600 dark:text-error-400" : "text-success-600 dark:text-success-400"}>
                          {" → "}
                          {formatFileSize(item.output.size)} (
                          {Math.round((1 - item.output.size / item.source.size) * 100)}% багассан)
                        </span>
                      )}
                    </span>
                  </span>
                  <select
                    value={item.quality}
                    onChange={(event) =>
                      startCompression(item.id, item.source, event.target.value as VideoQuality)
                    }
                    disabled={busy}
                    aria-label="Бичлэгийн чанар"
                    className={`${fieldClass.replace("w-full ", "")} h-9 w-36 shrink-0 py-0 pr-8 sm:w-48`}
                  >
                    {VIDEO_QUALITIES.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeVideo(item.id)}
                    disabled={busy}
                    aria-label={`${item.source.name} бичлэгийг хасах`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                {item.progress !== null && (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
                      <div
                        className="h-full bg-warning-500 transition-[width]"
                        style={{ width: `${Math.round(item.progress * 100)}%` }}
                      />
                    </div>
                    <span className="text-theme-xs text-gray-500 dark:text-gray-400">
                      Шахаж байна {Math.round(item.progress * 100)}%
                    </span>
                  </div>
                )}
                {item.error && (
                  <span className="text-theme-xs text-error-600 dark:text-error-400">{item.error}</span>
                )}
                {tooBig && (
                  <span className="text-theme-xs text-error-600 dark:text-error-400">
                    200MB-аас их байна — чанарыг бууруулна уу.
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {(audios.length > 0 || keep.some((item) => item.kind === "audio")) && (
        <ul className="flex flex-col gap-2">
          {keep
            .filter((item) => item.kind === "audio")
            .map((item) => (
              <AudioRow
                key={item.path}
                title={item.name ?? ""}
                size={item.size ?? 0}
                coverUrl={item.cover?.url ?? null}
                busy={busy}
                onTitle={(title) =>
                  setKeep((prev) => prev.map((other) => (other.path === item.path ? { ...other, name: title } : other)))
                }
                onRemove={() => setKeep((prev) => prev.filter((other) => other.path !== item.path))}
              />
            ))}
          {audios.map((item) => (
            <AudioRow
              key={item.id}
              title={item.title}
              size={item.file.size}
              coverUrl={item.coverUrl}
              busy={busy}
              onTitle={(title) => patchAudio(item.id, { title })}
              onPickCover={() => {
                coverTarget.current = item.id;
                coverInput.current?.click();
              }}
              onClearCover={item.cover ? () => setAudioCover(item.id, null) : undefined}
              onRemove={() => removeAudio(item.id)}
            />
          ))}
        </ul>
      )}

      {docs.length > 0 && (
        <ul className="flex flex-col gap-2">
          {docs.map((doc) => (
            <li
              key={doc.key}
              className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-50 text-accent-600 dark:bg-accent-500/10 dark:text-accent-400">
                <FileText className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-reading block truncate text-theme-sm font-medium text-gray-800 dark:text-white/90">
                  {doc.name}
                </span>
                <span className="text-theme-xs text-gray-500 dark:text-gray-400">
                  {extensionLabel(doc.name)}
                  {doc.size > 0 && ` · ${formatFileSize(doc.size)}`}
                </span>
              </span>
              <button
                type="button"
                onClick={doc.remove}
                disabled={busy}
                aria-label={`${doc.name} файлыг хасах`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {progress !== null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-white/5">
          <div
            className="h-full bg-accent-500 transition-[width]"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-error-50 px-4 py-2.5 text-theme-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1 border-t border-gray-100 pt-3 dark:border-white/5">
        <input ref={imageInput} type="file" accept="image/*" multiple onChange={pickFiles} className="hidden" />
        <input ref={videoInput} type="file" accept="video/*" multiple onChange={pickFiles} className="hidden" />
        <input ref={docInput} type="file" accept={POST_FILE_ACCEPT} multiple onChange={pickFiles} className="hidden" />
        <input ref={audioInput} type="file" accept={POST_AUDIO_ACCEPT} multiple onChange={pickFiles} className="hidden" />
        <input ref={coverInput} type="file" accept="image/*" onChange={pickCover} className="hidden" />
        <button
          type="button"
          onClick={() => imageInput.current?.click()}
          disabled={busy || total >= MAX_POST_MEDIA}
          className={toolClass}
        >
          <ImagePlus className="h-5 w-5 text-success-600 dark:text-success-400" strokeWidth={1.8} />
          Зураг
        </button>
        <button
          type="button"
          onClick={() => videoInput.current?.click()}
          disabled={busy || total >= MAX_POST_MEDIA}
          className={toolClass}
        >
          <Video className="h-5 w-5 text-error-500" strokeWidth={1.8} />
          Бичлэг
        </button>
        <button
          type="button"
          onClick={() => docInput.current?.click()}
          disabled={busy || total >= MAX_POST_MEDIA}
          className={toolClass}
        >
          <Paperclip className="h-5 w-5 text-blue-light-500" strokeWidth={1.8} />
          Файл
        </button>
        <button
          type="button"
          onClick={() => audioInput.current?.click()}
          disabled={busy || total >= MAX_POST_MEDIA}
          className={toolClass}
        >
          <Music className="h-5 w-5 text-warning-500" strokeWidth={1.8} />
          MP3
        </button>
        <button
          type="button"
          onClick={() => setShowLink((open) => !open)}
          disabled={busy}
          aria-pressed={showLink}
          className={toolClass}
        >
          <Link2 className="h-5 w-5 text-accent-600 dark:text-accent-400" strokeWidth={1.8} />
          Холбоос
        </button>
        {total > 0 && (
          <span className="text-theme-xs text-gray-400">
            {total}/{MAX_POST_MEDIA}
          </span>
        )}

        <div className="ml-auto flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-theme-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
            >
              Болих
            </button>
          )}
          <button
            type="submit"
            disabled={!canSubmit}
            className="h-9 rounded-lg bg-accent-600 px-5 text-theme-sm font-medium text-white transition-colors hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {compressing && !busy
              ? "Бичлэг шахаж байна..."
              : busy
              ? progress !== null
                ? `Байршуулж байна ${Math.round(progress * 100)}%`
                : "Түр хүлээнэ үү..."
              : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

type AudioRowProps = {
  title: string;
  size: number;
  coverUrl: string | null;
  busy: boolean;
  onTitle: (title: string) => void;
  /** Шинэ аудиод л — хадгалсан аудиогийн зургийг солихгүй */
  onPickCover?: () => void;
  onClearCover?: () => void;
  onRemove: () => void;
};

/** MP3-ийн мөр — нүүр зураг (дарж сонгоно), нэр, хэмжээ */
function AudioRow({ title, size, coverUrl, busy, onTitle, onPickCover, onClearCover, onRemove }: AudioRowProps) {
  const cover = coverUrl ? (
    /* eslint-disable-next-line @next/next/no-img-element -- Storage/түр blob URL */
    <img src={coverUrl} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-warning-500">
      <Music className="h-6 w-6" strokeWidth={1.8} />
      {onPickCover && <span className="text-[10px] leading-tight text-gray-500 dark:text-gray-400">Зураг</span>}
    </span>
  );

  return (
    <li className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
      <span className="relative shrink-0">
        {onPickCover ? (
          <button
            type="button"
            onClick={onPickCover}
            disabled={busy}
            title="Нүүр зураг сонгох"
            aria-label="Нүүр зураг сонгох"
            className="block h-16 w-16 overflow-hidden rounded-md border border-dashed border-gray-300 bg-white transition-colors hover:border-accent-400 dark:border-white/20 dark:bg-white/5"
          >
            {cover}
          </button>
        ) : (
          <span className="block h-16 w-16 overflow-hidden rounded-md border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5">
            {cover}
          </span>
        )}
        {onClearCover && (
          <button
            type="button"
            onClick={onClearCover}
            disabled={busy}
            aria-label="Нүүр зургийг хасах"
            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900/80 text-white hover:bg-gray-900"
          >
            <X className="h-3 w-3" strokeWidth={2.2} />
          </button>
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <input
          type="text"
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          disabled={busy}
          maxLength={MAX_POST_FILE_NAME}
          placeholder="MP3-ийн нэр"
          aria-label="MP3-ийн нэр"
          className={`${fieldClass} h-9 ${title.trim() ? "" : "border-error-400 dark:border-error-500/60"}`}
        />
        <span className="text-theme-xs text-gray-500 dark:text-gray-400">
          MP3{size > 0 && ` · ${formatFileSize(size)}`}
          {!title.trim() && <span className="text-error-600 dark:text-error-400"> · Нэр оруулна уу</span>}
        </span>
      </span>

      <button
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={`${title || "MP3"} аудиог хасах`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10"
      >
        <X className="h-4 w-4" strokeWidth={2} />
      </button>
    </li>
  );
}
