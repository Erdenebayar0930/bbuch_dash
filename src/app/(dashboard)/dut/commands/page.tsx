import { Metadata } from "next";

import DutBoardPage from "@/components/dut/DutBoardPage";

export const metadata: Metadata = {
  title: "Тушаал — Д.У.Т | ББУЧ",
  description: "Д.У.Т — Тушаал",
};

export default function Page() {
  return <DutBoardPage title="Тушаал" board="dut-commands" />;
}
