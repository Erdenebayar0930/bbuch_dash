import { Metadata } from "next";

import DutBoardPage from "@/components/dut/DutBoardPage";

export const metadata: Metadata = {
  title: "Судалгаа — Д.У.Т | ББУЧ",
  description: "Д.У.Т — Судалгаа",
};

export default function Page() {
  return <DutBoardPage title="Судалгаа" board="dut-research" />;
}
