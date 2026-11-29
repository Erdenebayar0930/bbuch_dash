import { Metadata } from "next";

import AimagGuard from "@/components/AimagGuard";
import BelieverTabs from "@/components/tahilt/BelieverTabs";

export const metadata: Metadata = {
  title: "Итгэгчид | ББУЧ",
  description: "Тахилт дахь чуулганы итгэгчдийн бүртгэл",
};

/**
 * Тахилт → Тахилт дахь чуулган → Итгэгчид. Насанд хүрэгсэд, Өсвөр, Хүүхэд нь
 * таб — бүртгэл нэмэх, засах (@see BelieverRegistry). Хүүхдэд холбоо барих хүн.
 */
export default function TahiltBelieversPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Итгэгчид</h1>

      <AimagGuard aimag="tahilt">
        <BelieverTabs />
      </AimagGuard>
    </div>
  );
}
