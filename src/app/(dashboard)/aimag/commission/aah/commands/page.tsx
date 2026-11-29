import { Metadata } from "next";

import AimagGuard from "@/components/AimagGuard";
import PostFeed from "@/components/posts/PostFeed";

export const metadata: Metadata = {
  title: "ААХ-ийн тушаал | ББУЧ",
  description: "Агуу захирамжийн аймгийн ААХ-ийн үйлчлэл — ААХ-ийн тушаал",
};

/** ААХ-ийн үйлчлэлийн дэд цэс — нийтлэлийн самбар (`board = aah-commands`) */
export default function Page() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">ААХ-ийн тушаал</h1>

      <AimagGuard aimag="commission">
        <PostFeed board="aah-commands" />
      </AimagGuard>
    </div>
  );
}
