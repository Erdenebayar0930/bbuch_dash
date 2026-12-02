"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import type { RefItem } from "@/lib/assets";

/** Харьцуулах түлхүүр — том жижиг үсэг, илүү зайг үл тооно (серверийн `sameName`-тай ижил) */
const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

type AssetNameComboboxProps = {
  id: string;
  /** Сонгосон нэр (Кодчиллын жагсаалт дахь бичлэгээр), сонгоогүй бол "" */
  value: string;
  names: RefItem[];
  disabled?: boolean;
  className?: string;
  onChange: (name: string) => void;
};

/**
 * Эд хөрөнгийн Нэр — жагсаалтаас сонгох эсвэл бичиж хайх. Бичсэн нэр
 * Кодчиллын жагсаалттай таарвал (том жижиг үсэг хамаарахгүй) шууд сонгогдоно;
 * нэрээр ч, кодын үсгээр ч (АТ) шүүнэ. Жагсаалтад байхгүй нэрийг сонгогдсонд
 * тооцохгүй — код нь Нэрийн үсгээс үүсдэг тул эхлээд Кодчилолд бүртгэнэ.
 */
export default function AssetNameCombobox({
  id,
  value,
  names,
  disabled = false,
  className = "",
  onChange,
}: AssetNameComboboxProps) {
  /** Бичиж буй текст; null бол сонгосон нэрийг (value) харуулна */
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);

  const text = draft ?? value;
  const query = normalize(text);

  const options = useMemo(() => {
    // Сонгосон нэр яг бичигдсэн байвал шүүхгүй — бүх жагсаалтыг харуулна
    if (!query || query === normalize(value)) return names;
    const letter = text.trim().toUpperCase();
    const matched = names.filter(
      (item) => normalize(item.name).includes(query) || (!!item.codeLetter && item.codeLetter.startsWith(letter))
    );
    // Бичсэнээр ЭХЭЛСЭН нэрс дээр нь («то» → Тогоо, Тоос сорогч, дараа нь Таваг /том/)
    const starts = (item: RefItem) => (normalize(item.name).startsWith(query) ? 0 : 1);
    return matched.sort((a, b) => starts(a) - starts(b));
  }, [names, query, text, value]);

  // Сумаар гүйлгэхэд идэвхтэй мөр харагдах хэсэгт байна
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const select = (item: RefItem) => {
    onChange(item.name);
    setDraft(null);
    setOpen(false);
  };

  const handleInput = (next: string) => {
    setDraft(next);
    setOpen(true);
    setActive(0);
    // Бүтнээр нь зөв бичсэн бол жагсаалтаас дарахгүйгээр сонгогдоно
    const match = names.find((item) => normalize(item.name) === normalize(next));
    onChange(match?.name ?? "");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((prev) => (prev + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      // Жагсаалт нээлттэй үед Enter маягтыг илгээхгүй — мөрийг сонгоно
      if (open && options[active]) {
        event.preventDefault();
        select(options[active]);
      }
    } else if (event.key === "Escape" && open) {
      // Эхний Escape зөвхөн жагсаалтыг хаана, цонхыг биш
      event.stopPropagation();
      setOpen(false);
    }
  };

  const unknown = !!query && !value && !disabled;
  const listId = `${id}-options`;

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-option-${active}` : undefined}
        autoComplete="off"
        value={text}
        disabled={disabled}
        placeholder="Нэрээ бичих эсвэл сонгох"
        onChange={(event) => handleInput(event.target.value)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          // Сонгогдсон бол Кодчиллын жагсаалт дахь бичлэгээр нь харуулна
          if (value) setDraft(null);
        }}
        onKeyDown={handleKeyDown}
        className={`${className} pr-9 disabled:opacity-60`}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
        strokeWidth={1.8}
      />

      {open && !disabled && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          // Мөр дээр дарахад талбар фокусаа алдаж, жагсаалт түрүүлж хаагдахаас сэргийлнэ
          onMouseDown={(event) => event.preventDefault()}
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-white/10 dark:bg-gray-900"
        >
          {options.length === 0 ? (
            <li className="px-3.5 py-2 text-theme-sm text-gray-500 dark:text-gray-400">Тохирох нэр алга.</li>
          ) : (
            options.map((item, index) => (
              <li
                key={item.id}
                id={`${id}-option-${index}`}
                data-index={index}
                role="option"
                aria-selected={item.name === value}
                onMouseEnter={() => setActive(index)}
                onClick={() => select(item)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-theme-sm ${
                  index === active
                    ? "bg-accent-50 text-accent-700 dark:bg-accent-500/10 dark:text-accent-300"
                    : "text-gray-800 dark:text-gray-200"
                } ${item.name === value ? "font-medium" : ""}`}
              >
                <span>{item.name}</span>
                {item.codeLetter && <span className="font-mono text-theme-xs text-gray-400">{item.codeLetter}</span>}
              </li>
            ))
          )}
        </ul>
      )}

      {unknown && !open && (
        <p className="mt-1 text-theme-xs text-error-600 dark:text-error-400">
          «{text.trim()}» Кодчилолд бүртгэгдээгүй — жагсаалтаас сонгох эсвэл «Кодчилол» табд нэмнэ үү.
        </p>
      )}
    </div>
  );
}
