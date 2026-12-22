import { Metadata } from "next";

import WordMinistryTabs from "@/components/word/WordMinistryTabs";

export const metadata: Metadata = {
  title: "Үгийн үйлчлэл | ББУЧ",
  description: "Үгийн үйлчлэл",
};

/** Үгийн үйлчлэл — Үгийн цаг, Гарын авлагын лайв (аймгуудын гарын авлага). */
export default function WordMinistryPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Үгийн үйлчлэл</h1>
      <WordMinistryTabs />
    </div>
  );
}
