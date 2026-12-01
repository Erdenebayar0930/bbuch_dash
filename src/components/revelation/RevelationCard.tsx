"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";

import { formatRevelationDate } from "@/data/revelationOptions";
import type { Revelation } from "@/lib/revelations";
import { revelationFontClass, useRevelationFontSize } from "@/lib/revelationFontSize";

type RevelationCardProps = {
  revelation: Revelation;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onOpenImage: (src: string) => void;
};


/**
 * Илчлэл нь өөрөө гол — нийтэлсэн хүн харагдахгүй. Бичвэр зүүн тийш шахсан, томоор,
 * зураг нь доор, хамгийн доор жижгээр огноо ба илчлэл авсан хүн
 * («2026 оны 11-р сарын 16 · Г.Мөнгөнцэцэг»). Огноо нь илчлэл ирсэн өдөр
 * (`revealedOn`) — нийтэлсэн цаг биш, нөхөж оруулж болно.
 */
export default function RevelationCard({
  revelation,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onOpenImage,
}: RevelationCardProps) {
  const { size: fontSize } = useRevelationFontSize();
  const [detailOpen, setDetailOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Цэсний гадна дарвал хаана
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const { body, images } = revelation;

  // Картад 6 мөрөөс давж байгаа эсэх — давбал «Дэлгэрэнгүй» гаргана.
  // Өргөн, үсгийн хэмжээ өөрчлөгдөхөд дахин хэмжинэ.
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const element = bodyRef.current;
    if (!element) return;
    const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [body, fontSize]);

  /** Картад бүгд багтахгүй бол бүтэн дэлгэцээр үзэх хэрэгтэй */
  const truncated = overflows || images.length > 4;

  return (
    <article className="surface flex h-full flex-col overflow-hidden">
      <header className="flex min-h-4 justify-end gap-1 px-2 pt-2">
        <button
          type="button"
          onClick={() => setDetailOpen(true)}
          aria-label="Дэлгэрэнгүй — бүтэн дэлгэцээр"
          title="Дэлгэрэнгүй"
          className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
        >
          <Maximize2 className="h-4 w-4" strokeWidth={1.8} />
        </button>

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
      </header>

      {body && (
        <div className="px-5 pt-1 text-left">
          <p
            ref={bodyRef}
            className={`line-clamp-6 whitespace-pre-line break-words leading-relaxed text-gray-900 dark:text-white/90 ${revelationFontClass(fontSize)}`}
          >
            {body}
          </p>
        </div>
      )}

      {truncated && (
        <div className="px-5 pt-1">
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className="text-[14px] font-semibold text-accent-600 hover:underline dark:text-accent-400"
          >
            Дэлгэрэнгүй
          </button>
        </div>
      )}

      {images.length > 0 && (
        <ImageGrid images={images.map((image) => image.url)} onOpen={onOpenImage} />
      )}

      {/* Картуудын өндөр ялгаатай тул огноог доод ирмэгт шахна */}
      <footer className="mt-auto px-5 pb-4 pt-4 text-left text-theme-xs text-gray-400 dark:text-gray-500">
        {formatRevelationDate(revelation.revealedOn)}
        {" · "}
        {revelation.receivedBy}
      </footer>

      {detailOpen && (
        <RevelationDetail
          revelation={revelation}
          fontClass={revelationFontClass(fontSize)}
          onClose={() => setDetailOpen(false)}
          onOpenImage={onOpenImage}
        />
      )}
    </article>
  );
}

/**
 * Илчлэлийг бүтэн дэлгэцээр — бичвэр бүтнээрээ, зураг бүгд том (@see PostCard PostDetail).
 * `body`-д portal хийнэ: карт `overflow-hidden` тул дотор нь `fixed` давхарга
 * зөв харагдахгүй. Зургийг дарахад ImageViewer (илүү өндөр z) дээр нь нээгдэнэ.
 */
function RevelationDetail({
  revelation,
  fontClass,
  onClose,
  onOpenImage,
}: {
  revelation: Revelation;
  fontClass: string;
  onClose: () => void;
  onOpenImage: (src: string) => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const images = revelation.images.map((image) => image.url);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Илчлэл"
      className="fixed inset-0 z-99999 overflow-y-auto bg-white dark:bg-gray-950"
    >
      <div className="sticky top-0 z-10 border-b border-gray-100 pt-[env(safe-area-inset-top)] bg-white/90 backdrop-blur dark:border-white/5 dark:bg-gray-950/90">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <p className="min-w-0 flex-1 truncate text-theme-sm text-gray-500 dark:text-gray-400">
            {formatRevelationDate(revelation.revealedOn)}
            {" · "}
            {revelation.receivedBy}
          </p>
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

      <div className="mx-auto flex max-w-5xl flex-col gap-4 pb-12 pt-6 sm:px-6">
        {revelation.body && (
          <p
            className={`mx-auto w-full max-w-3xl whitespace-pre-line break-words px-4 leading-relaxed text-gray-900 sm:px-0 dark:text-white/90 ${fontClass}`}
          >
            {revelation.body}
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
                <img src={src} alt="" loading="lazy" className="mx-auto max-h-[80vh] w-full object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/**
 * Facebook-ийн зургийн тор: 1 → бүтэн, 2 → хоёр багана, 3 → нэг том +
 * хоёр жижиг, 4+ → 2×2, илүү гарсныг сүүлийн нүдэн дээр «+N»-ээр харуулна.
 */
function ImageGrid({ images, onOpen }: { images: string[]; onOpen: (src: string) => void }) {
  const shown = images.slice(0, 4);
  const extra = images.length - shown.length;

  const cell = (src: string, index: number, className: string) => (
    <button
      key={`${src}-${index}`}
      type="button"
      onClick={() => onOpen(src)}
      aria-label={`Зураг ${index + 1}-ийг томоор харах`}
      className={`relative block overflow-hidden bg-gray-100 dark:bg-white/5 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Firebase Storage URL */}
      <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      {extra > 0 && index === shown.length - 1 && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-semibold text-white">
          +{extra}
        </span>
      )}
    </button>
  );

  if (shown.length === 1) {
    return (
      <div className="mt-3">
        <button
          type="button"
          onClick={() => onOpen(shown[0])}
          aria-label="Зургийг томоор харах"
          className="block w-full bg-gray-100 dark:bg-white/5"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Firebase Storage URL */}
          <img src={shown[0]} alt="" loading="lazy" className="aspect-video w-full object-cover" />
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 grid grid-cols-2 gap-0.5">
      {shown.map((src, index) =>
        cell(
          src,
          index,
          shown.length === 3 && index === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"
        )
      )}
    </div>
  );
}
