import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { readBeliever } from "@/data/believerOptions";
import { badRequest, forbidden, isAdminRole, serverError } from "@/lib/api/auth";
import { requireTahilt } from "@/lib/api/tahiltPlan";
import { db } from "@/lib/db";
import { tahiltBelievers } from "@/lib/db/schema";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notFound = () => NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });

/** Бүртгэлийг засна — Тахилтын гишүүн бүр (нэгдсэн бүртгэл) */
export async function PATCH(request: NextRequest, context: Params) {
  const result = await requireTahilt(request);
  if ("error" in result) return result.error;

  const { id } = await context.params;
  if (!UUID.test(id)) return notFound();

  const parsed = readBeliever(await request.json().catch(() => ({})));
  if (!parsed.ok) return badRequest(parsed.error);

  try {
    const [updated] = await db
      .update(tahiltBelievers)
      .set({ ...parsed.value, updatedAt: new Date() })
      .where(eq(tahiltBelievers.id, id))
      .returning();
    if (!updated) return notFound();
    return NextResponse.json({ believer: updated });
  } catch (error) {
    return serverError(error, "Бүртгэл засахад алдаа гарлаа");
  }
}

/** Устгана — бүртгэсэн хүн эсвэл админ */
export async function DELETE(request: NextRequest, context: Params) {
  const result = await requireTahilt(request);
  if ("error" in result) return result.error;

  const { id } = await context.params;
  if (!UUID.test(id)) return notFound();

  try {
    const [existing] = await db
      .select({ createdBy: tahiltBelievers.createdBy })
      .from(tahiltBelievers)
      .where(eq(tahiltBelievers.id, id))
      .limit(1);
    if (!existing) return notFound();
    if (existing.createdBy !== result.caller.uid && !isAdminRole(result.caller.user?.role)) {
      return forbidden("Зөвхөн бүртгэсэн хүн эсвэл админ устгана.");
    }

    await db.delete(tahiltBelievers).where(eq(tahiltBelievers.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error, "Бүртгэл устгахад алдаа гарлаа");
  }
}
