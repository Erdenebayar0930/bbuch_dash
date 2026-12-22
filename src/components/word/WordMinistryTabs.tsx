"use client";

import React, { useState } from "react";

import { useUser } from "@/app/(auth)/UserProvider";
import PostBoardTabs from "@/components/posts/PostBoardTabs";
import PostFeed from "@/components/posts/PostFeed";
import { HANDBOOK_BOARDS, boardAimag } from "@/data/postOptions";
import { aimags, labelOf } from "@/data/profileOptions";
import { isAdminRole } from "@/lib/permissions";

const TABS = [
  { key: "word-hour", label: "Үгийн цаг" },
  { key: "handbook", label: "Гарын авлагын лайв" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/**
 * Аймгуудын гарын авлага — аймаг бүр нэг дэд таб. Хэрэглэгч зөвхөн өөрийн
 * харьяалагдах аймгийнхыг харна (админ бүгдийг). Жинхэнэ хаалт нь API
 * (@see RESTRICTED_BOARDS); энд зөвхөн табыг нууна.
 */
function HandbookBoards() {
  const { user } = useUser();
  const admin = isAdminRole(user?.role);
  const mine = user?.aimags ?? [];

  const tabs = HANDBOOK_BOARDS.filter((board) => admin || mine.includes(boardAimag(board) ?? "")).map(
    (board) => ({ board, label: labelOf(aimags, boardAimag(board) ?? "") })
  );

  if (tabs.length === 0) {
    return (
      <p className="surface p-6 text-center text-theme-sm text-gray-500 dark:text-gray-400">
        Та аль нэг аймагт харьяалагдаагүй байна. Гарын авлага харахын тулд админаас аймгийн харьяалал авна уу.
      </p>
    );
  }

  return <PostBoardTabs key={tabs.map((tab) => tab.board).join()} label="Аймгуудын гарын авлага" tabs={tabs} />;
}

/**
 * Үгийн үйлчлэлийн табууд.
 *
 * «Үгийн цаг» — он сартай бичлэгийн самбар. «Гарын авлагын лайв» — аймгуудын
 * гарын авлага: нийтлэл бүр нэг хичээл (олон бичлэг + эх Word/PDF; Word-ыг
 * тухайн аймгийн гишүүд Google Docs-оор засна).
 */
export default function WordMinistryTabs() {
  const [active, setActive] = useState<TabKey>("word-hour");

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Үгийн үйлчлэл"
        className="flex gap-x-1 overflow-x-auto overflow-y-hidden no-scrollbar border-b border-gray-200 dark:border-white/10"
      >
        {TABS.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`word-${tab.key}-tab`}
              aria-selected={selected}
              aria-controls={`word-${tab.key}-panel`}
              onClick={() => setActive(tab.key)}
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

      <div role="tabpanel" id={`word-${active}-panel`} aria-labelledby={`word-${active}-tab`}>
        {active === "word-hour" ? <PostFeed board="word-hour" /> : <HandbookBoards />}
      </div>
    </div>
  );
}
