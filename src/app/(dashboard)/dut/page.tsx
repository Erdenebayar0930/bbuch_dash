import { redirect } from "next/navigation";

/** Хуучин `/dut` холбоос (мэдэгдэл г.м.) — одоо дэд цэстэй тул Илчлэл рүү */
export default function DutPage() {
  redirect("/dut/revelation");
}
