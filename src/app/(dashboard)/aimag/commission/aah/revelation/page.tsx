import { Metadata } from "next";

import AimagGuard from "@/components/AimagGuard";
import PostFeed from "@/components/posts/PostFeed";

export const metadata: Metadata = {
  title: "ААХ-ийн илчлэл | ББУЧ",
  description: "Агуу захирамжийн аймгийн ААХ-ийн үйлчлэл — ААХ-ийн илчлэл",
};

/** ААХ-ийн үйлчлэлийн дэд цэс — нийтлэлийн самбар (`board = aah-revelation`) */
export default function Page() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">ААХ-ийн илчлэл</h1>

      <AimagGuard aimag="commission">
        <PostFeed board="aah-revelation" />
      </AimagGuard>
    </div>
  );
}
