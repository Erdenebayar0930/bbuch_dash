import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { isBelieverCategory, readBeliever } from "@/data/believerOptions";
import { badRequest, serverError } from "@/lib/api/auth";
import { requireTahilt } from "@/lib/api/tahiltPlan";
import { db } from "@/lib/db";
import { tahiltBelievers } from "@/lib/db/schema";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `?category=` ангиллын итгэгчид, овог нэрээр — Тахилтын гишүүн эсвэл админ */
export async function GET(request: NextRequest) {
  const result = await requireTahilt(request);
  if ("error" in result) return result.error;

  const category = request.nextUrl.searchParams.get("category");
  if (!isBelieverCategory(category)) return badRequest("Ангилал буруу байна.");

  try {
    const rows = await db
      .select()
      .from(tahiltBelievers)
      .where(eq(tahiltBelievers.category, category))
      .orderBy(asc(tahiltBelievers.lastName), asc(tahiltBelievers.firstName));
    return NextResponse.json({ believers: rows });
  } catch (error) {
    return serverError(error, "Итгэгчдийн бүртгэл уншихад алдаа гарлаа");
  }
}

/** Шинэ бүртгэл — Тахилтын гишүүн эсвэл админ */
export async function POST(request: NextRequest) {
  const result = await requireTahilt(request);
  if ("error" in result) return result.error;

  const parsed = readBeliever(await request.json().catch(() => ({})));
  if (!parsed.ok) return badRequest(parsed.error);

  try {
    const [created] = await db
      .insert(tahiltBelievers)
      .values({ ...parsed.value, createdBy: result.caller.uid })
      .returning();
    return NextResponse.json({ believer: created });
  } catch (error) {
    return serverError(error, "Бүртгэл нэмэхэд алдаа гарлаа");
  }
}
