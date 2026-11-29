"use client";

import React, { useState } from "react";

import BelieverRegistry from "@/components/tahilt/BelieverRegistry";
import { BELIEVER_CATEGORIES, type BelieverCategory } from "@/data/believerOptions";

/** Итгэгчид — Насанд хүрэгсэд, Өсвөр, Хүүхэд таб бүр тусдаа бүртгэлтэй */
export default function BelieverTabs() {
  const [active, setActive] = useState<BelieverCategory>("adults");

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Итгэгчид"
        className="flex flex-wrap gap-x-1 border-b border-gray-200 dark:border-white/10"
      >
        {BELIEVER_CATEGORIES.map((item) => {
          const selected = item.key === active;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={`believers-tab-${item.key}`}
              aria-selected={selected}
              aria-controls={`believers-panel-${item.key}`}
              onClick={() => setActive(item.key)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-theme-sm font-medium transition-colors ${
                selected
                  ? "border-accent-600 text-accent-700 dark:border-accent-400 dark:text-accent-300"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`believers-panel-${active}`} aria-labelledby={`believers-tab-${active}`}>
        <BelieverRegistry key={active} category={active} />
      </div>
    </div>
  );
}
