import { Metadata } from "next";

import PostBoardTabs from "@/components/posts/PostBoardTabs";

export const metadata: Metadata = {
  title: "Үгийн үйлчлэл | ББУЧ",
  description: "Үгийн үйлчлэл",
};

/**
 * Үгийн үйлчлэл — таб бүр он сартай нийтлэлийн самбар. Бичлэгийг
 * байршуулахаас өмнө компьютер дээр нь чанар сонгож шахна
 * (@see VIDEO_COMPRESS_BOARDS).
 */
export default function WordMinistryPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Үгийн үйлчлэл</h1>
      <PostBoardTabs
        label="Үгийн үйлчлэл"
        tabs={[
          { board: "word-hour", label: "Үгийн цаг" },
          { board: "handbook-live", label: "Гарын авлагын лайв" },
        ]}
      />
    </div>
  );
}
