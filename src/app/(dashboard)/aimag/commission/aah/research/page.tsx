import { Metadata } from "next";

import AimagGuard from "@/components/AimagGuard";
import PostBoardTabs from "@/components/posts/PostBoardTabs";
import type { PostBoard } from "@/data/postOptions";

export const metadata: Metadata = {
  title: "Судалгаа | ББУЧ",
  description: "Агуу захирамжийн аймгийн ААХ-ийн үйлчлэл — Судалгаа",
};

/** Судалгааны 7 сэдэв — таб бүр тусдаа нийтлэлийн самбар (`board = aah-r-*`) */
const TABS: { board: PostBoard; label: string }[] = [
  { board: "aah-r-livestock", label: "Мал аж ахуй, тэжээвэр амьтны аж ахуй" },
  { board: "aah-r-farming", label: "Хүнс хөдөө аж ахуй, газар тариалан" },
  { board: "aah-r-ecology", label: "Байгаль, орчин, экологийн тэнцвэрт байдлыг бий болгоход чиглэсэн ажлууд" },
  { board: "aah-r-water", label: "Усан хангамж, ундны цэвэр усны болон бусад усны нөөц" },
  { board: "aah-r-materials", label: "Байгалийн түүхий эд боловсруулах, баялаг бүтээх" },
  { board: "aah-r-plastic", label: "Хуванцар материалуудаас татгалзах нөөц" },
  { board: "aah-r-legal", label: "Эрх зүйн орчныг сайжруулах" },
];

export default function AahResearchPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Судалгаа</h1>

      <AimagGuard aimag="commission">
        <PostBoardTabs label="Судалгаа" tabs={TABS} variant="cards" />
      </AimagGuard>
    </div>
  );
}
