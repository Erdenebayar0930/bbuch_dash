import { Metadata } from "next";

import DutBoardPage from "@/components/dut/DutBoardPage";

export const metadata: Metadata = {
  title: "Хийгдсэн тулаан — Д.У.Т | ББУЧ",
  description: "Д.У.Т — Хийгдсэн тулаан",
};

export default function Page() {
  return <DutBoardPage title="Хийгдсэн тулаан" board="dut-battles" />;
}
