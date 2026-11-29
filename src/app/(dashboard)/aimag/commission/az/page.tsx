import { Metadata } from "next";

import AimagGuard from "@/components/AimagGuard";
import PostBoardTabs from "@/components/posts/PostBoardTabs";
import type { PostBoard } from "@/data/postOptions";

export const metadata: Metadata = {
  title: "АЗ-ийн үйлчлэл | ББУЧ",
  description: "Агуу захирамжийн аймгийн АЗ-ийн үйлчлэл — нийтлэлүүд",
};

const TABS: { board: PostBoard; label: string }[] = [
  { board: "az-research", label: "Олон улсын судалгаа" },
  { board: "az-life", label: "Амийн үйлчлэл" },
  { board: "az-intercession", label: "Зуучлан залбирал" },
  { board: "az-gospel", label: "Сайнмэдээ тараалт" },
  { board: "az-team-gospel", label: "Багийн ЗБ сайнмэдээ" },
];

/**
 * Агуу захирамжийн аймгийн «АЗ-ийн үйлчлэл» — таб бүр тусдаа нийтлэлийн
 * самбар (бичвэр, зураг, бичлэг, файл), `board = az-*`.
 */
export default function CommissionAzPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">АЗ-ийн үйлчлэл</h1>

      <AimagGuard aimag="commission">
        <PostBoardTabs label="АЗ-ийн үйлчлэл" tabs={TABS} />
      </AimagGuard>
    </div>
  );
}
