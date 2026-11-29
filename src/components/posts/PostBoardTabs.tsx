"use client";

import React, { useState } from "react";

import PostFeed from "@/components/posts/PostFeed";
import type { PostBoard } from "@/data/postOptions";

type PostBoardTabsProps = {
  /** Табын жагсаалтын нэр (дэлгэц уншигчид) */
  label: string;
  /** Таб бүр — өөрийн нийтлэлийн самбартай */
  tabs: { board: PostBoard; label: string }[];
  /**
   * `underline` — богино нэртэй табууд нэг мөрөнд (анхдагч).
   * `cards` — урт нэртэй олон сэдэв: дугаартай карт торонд, нэр бүтнээрээ.
   */
  variant?: "underline" | "cards";
};

/**
 * Нийтлэлийн самбаруудыг табаар — таб бүр тусдаа `board`-той PostFeed.
 * Хуудас бүрт шинэ таб компонент бичихгүйн тулд (@see PraiseHallTabs-тай ижил загвар).
 */
export default function PostBoardTabs({ label, tabs, variant = "underline" }: PostBoardTabsProps) {
  const [active, setActive] = useState<PostBoard>(tabs[0].board);

  const panel = (
    <div role="tabpanel" id={`${active}-panel`} aria-labelledby={`${active}-tab`}>
      {/* key — таб солиход өмнөх самбарын төлөв үлдэхгүй */}
      <PostFeed key={active} board={active} />
    </div>
  );

  if (variant === "cards") {
    const current = tabs.find((tab) => tab.board === active);
    return (
      <div className="flex flex-col gap-5">
        <div
          role="tablist"
          aria-label={label}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {tabs.map((tab, index) => {
            const selected = tab.board === active;
            return (
              <button
                key={tab.board}
                type="button"
                role="tab"
                id={`${tab.board}-tab`}
                aria-selected={selected}
                aria-controls={`${tab.board}-panel`}
                onClick={() => setActive(tab.board)}
                className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-theme-sm font-medium leading-snug transition-colors ${
                  selected
                    ? "border-accent-500 bg-accent-50 text-accent-800 dark:border-accent-400 dark:bg-accent-500/10 dark:text-accent-200"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:bg-white/5"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-theme-xs font-semibold ${
                    selected
                      ? "bg-accent-600 text-white dark:bg-accent-500"
                      : "bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400"
                  }`}
                >
                  {index + 1}
                </span>
                <span className="pt-0.5">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Сонгосон сэдэв — доорх нийтлэлүүд аль сэдвийнх болохыг тодорхой харуулна */}
        {current && (
          <h2 className="border-l-4 border-accent-500 pl-3 text-lg font-semibold text-gray-900 dark:text-white">
            {current.label}
          </h2>
        )}

        {panel}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label={label}
        className="flex gap-x-1 overflow-x-auto overflow-y-hidden no-scrollbar border-b border-gray-200 dark:border-white/10"
      >
        {tabs.map((tab) => {
          const selected = tab.board === active;
          return (
            <button
              key={tab.board}
              type="button"
              role="tab"
              id={`${tab.board}-tab`}
              aria-selected={selected}
              aria-controls={`${tab.board}-panel`}
              onClick={() => setActive(tab.board)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-theme-sm font-medium transition-colors ${
                selected
                  ? "border-accent-600 text-accent-700 dark:border-accent-400 dark:text-accent-300"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {panel}
    </div>
  );
}
