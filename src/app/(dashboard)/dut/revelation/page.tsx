import { Metadata } from "next";

import DutBoardPage from "@/components/dut/DutBoardPage";

export const metadata: Metadata = {
  title: "Илчлэл — Д.У.Т | ББУЧ",
  description: "Д.У.Т — Илчлэл",
};

export default function Page() {
  return <DutBoardPage title="Илчлэл" board="dut" />;
}
