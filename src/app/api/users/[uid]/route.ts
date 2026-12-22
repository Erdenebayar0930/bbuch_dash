import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import {
  badRequest,
  forbidden,
  requireAdmin,
  serverError,
  toActor,
} from "@/lib/api/auth";
import { aimags, isValidOption } from "@/data/profileOptions";
import { syncUserClaims } from "@/lib/api/claims";
import { notifyUsers } from "@/lib/api/notify";
import { syncMemberDocAccess } from "@/lib/api/postDocuments";
import { db } from "@/lib/db";
import { adminAuth } from "@/lib/firebaseAdmin";
import {
  assetChecks,
  children,
  donationBoxVisits,
  guardPointVisits,
  scheduleShifts,
  tasks,
  users,
  welfareAids,
} from "@/lib/db/schema";
import {
  asRole,
  canAssignGroups,
  canChangeRole,
  canChangeStatus,
  isAdminRole,
  keepsLastSuper,
  type Permission,
  type Target,
  type UserRole,
  type UserStatus,
} from "@/lib/permissions";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roles = new Set<UserRole>(["super", "admin", "user"]);
const statuses = new Set<UserStatus>(["active", "pending", "blocked"]);

/** Улаанбаатарын өнөөдөр, YYYY-MM-DD — ээлжийн `date` текстэй харьцуулна */
const todayInUlaanbaatar = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar" }).format(
    new Date()
  );

/**
 * Нэг хэрэглэгчийн дэлгэрэнгүй тайлан (зөвхөн админ): профайл, хүүхдүүд,
 * хийсэн ажлын тоо. Тоонууд нь нэг удаагийн дүн шинжилгээнд зориулсан тул
 * мөр бүрийг биш, нийлбэрийг л буцаана.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const result = await requireAdmin(request);
  if ("error" in result) return result.error;

  const { uid } = await context.params;
  const today = todayInUlaanbaatar();

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!user) {
      return NextResponse.json({ error: "Хэрэглэгч олдсонгүй." }, { status: 404 });
    }

    const count = sql<number>`(count(*))::int`;

    const [childRows, taskRows, [shiftStats], [guard], [donation], [asset], [aid]] =
      await Promise.all([
        db
          .select({
            name: children.name,
            birthDate: children.birthDate,
            gender: children.gender,
          })
          .from(children)
          .where(eq(children.uid, uid))
          .orderBy(asc(children.position)),
        db
          .select({ status: tasks.status, count })
          .from(tasks)
          .where(eq(tasks.assignedTo, uid))
          .groupBy(tasks.status),
        db
          .select({
            total: count,
            done: sql<number>`(count(*) filter (where ${scheduleShifts.doneAt} is not null))::int`,
            upcoming: sql<number>`(count(*) filter (where ${scheduleShifts.doneAt} is null and ${scheduleShifts.date} >= ${today}))::int`,
            missed: sql<number>`(count(*) filter (where ${scheduleShifts.doneAt} is null and ${scheduleShifts.date} < ${today}))::int`,
          })
          .from(scheduleShifts)
          .where(eq(scheduleShifts.assignedTo, uid)),
        db
          .select({ count, last: sql<string | null>`max(${guardPointVisits.visitedAt})` })
          .from(guardPointVisits)
          .where(eq(guardPointVisits.visitedBy, uid)),
        db
          .select({ count, last: sql<string | null>`max(${donationBoxVisits.visitedAt})` })
          .from(donationBoxVisits)
          .where(eq(donationBoxVisits.visitedBy, uid)),
        db
          .select({ count, last: sql<string | null>`max(${assetChecks.checkedAt})` })
          .from(assetChecks)
          .where(eq(assetChecks.checkedBy, uid)),
        db
          .select({ count, last: sql<string | null>`max(${welfareAids.providedAt})` })
          .from(welfareAids)
          .where(eq(welfareAids.providedBy, uid)),
      ]);

    return NextResponse.json({
      user,
      children: childRows,
      activity: {
        tasks: Object.fromEntries(taskRows.map((row) => [row.status, row.count])),
        shifts: shiftStats ?? { total: 0, done: 0, upcoming: 0, missed: 0 },
        guardVisits: guard,
        donationVisits: donation,
        assetChecks: asset,
        welfareAids: aid,
      },
    });
  } catch (error) {
    return serverError(error, "Хэрэглэгчийн тайланг уншихад алдаа гарлаа");
  }
}

/** Нэг хүнд оноож болох дуудлагын дээд тоо */
const MAX_CALLINGS = 5;

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Олон аймаг — жагсаалтад байгаа утга, давхардалгүй */
function readAimags(input: unknown): Parsed<string[]> {
  if (!Array.isArray(input)) {
    return { ok: false, error: "aimags нь жагсаалт байх ёстой." };
  }

  const seen: string[] = [];

  for (const item of input) {
    if (typeof item !== "string" || item === "" || !isValidOption(aimags, item)) {
      return { ok: false, error: `Аймаг буруу байна: ${String(item)}` };
    }
    if (!seen.includes(item)) seen.push(item);
  }

  return { ok: true, value: seen };
}

/** Дуудлагууд — чөлөөт текст, дээд тал нь MAX_CALLINGS */
function readCallings(input: unknown): Parsed<string[]> {
  if (!Array.isArray(input)) {
    return { ok: false, error: "callings нь жагсаалт байх ёстой." };
  }

  const result: string[] = [];

  for (const item of input) {
    if (typeof item !== "string") {
      return { ok: false, error: "Дуудлага нь текст байх ёстой." };
    }

    const value = item.trim();
    // Хоосон мөрийг чимээгүй алгасна — маягт дээр бөглөөгүй мөр үлдэж болно
    if (value === "") continue;
    if (value.length > 100) {
      return { ok: false, error: "Дуудлага 100 тэмдэгтээс урт байж болохгүй." };
    }
    if (!result.includes(value)) result.push(value);
  }

  if (result.length > MAX_CALLINGS) {
    return {
      ok: false,
      error: `Дуудлага дээд тал нь ${MAX_CALLINGS} байна.`,
    };
  }

  return { ok: true, value: result };
}

/** Идэвхтэй супер админы тоо — хүсэлт тутамд нэг удаа л уншина. */
function activeSuperCounter() {
  let cached: Promise<number> | null = null;

  return () => {
    cached ??= db
      .select({ uid: users.uid })
      .from(users)
      .where(and(eq(users.role, "super"), eq(users.status, "active")))
      .then((rows) => rows.length);

    return cached;
  };
}

/**
 * Хэрэглэгчийн эрх / төлөв / хороог өөрчилнө.
 *
 * Шалгалт нь шатлалтай: эрх олгохыг зөвхөн супер админ хийнэ, төлөв ба хороог
 * админ хийж болох ч зөвхөн өөрөөсөө доогуур эрхтэй хэрэглэгч дээр. Дүрмүүд
 * @/lib/permissions дотор — UI ч мөн адил тэндээс уншина.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const result = await requireAdmin(request);
  if ("error" in result) return result.error;

  const { uid } = await context.params;
  const actor = toActor(result.caller);
  const countActiveSupers = activeSuperCounter();

  try {
    const body = await request.json();

    const [targetRow] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!targetRow) {
      return NextResponse.json({ error: "Хэрэглэгч олдсонгүй." }, { status: 404 });
    }

    const target: Target = { uid: targetRow.uid, role: asRole(targetRow.role) };
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const checks: Permission[] = [];

    if (body.role !== undefined) {
      if (!roles.has(body.role)) return badRequest("role утга буруу байна.");

      checks.push(
        canChangeRole(actor, target, body.role),
        keepsLastSuper(target, await countActiveSupers(), { nextRole: body.role })
      );
      patch.role = body.role;
    }

    if (body.status !== undefined) {
      if (!statuses.has(body.status)) {
        return badRequest("status утга буруу байна.");
      }

      checks.push(
        canChangeStatus(actor, target),
        keepsLastSuper(target, await countActiveSupers(), {
          nextStatus: body.status,
        })
      );
      patch.status = body.status;
    }

    // Аймаг ба дуудлага нь эрхийн шатлалд нөлөөлөхгүй бүлэг — хороотой ижил
    // шалгалт. Хэрэглэгч өөрөө эдгээрийг засах боломжгүй (/api/users/me-д алга).
    if (body.aimags !== undefined) {
      const parsed = readAimags(body.aimags);
      if (!parsed.ok) return badRequest(parsed.error);

      checks.push(canAssignGroups(actor, target));
      patch.aimags = parsed.value;
    }

    if (body.callings !== undefined) {
      const parsed = readCallings(body.callings);
      if (!parsed.ok) return badRequest(parsed.error);

      checks.push(canAssignGroups(actor, target));
      patch.callings = parsed.value;
    }

    if (body.canNotify !== undefined) {
      if (typeof body.canNotify !== "boolean") {
        return badRequest("canNotify нь true/false байна.");
      }

      checks.push(canAssignGroups(actor, target));
      patch.canNotify = body.canNotify;
    }

    if (body.canCode !== undefined) {
      if (typeof body.canCode !== "boolean") {
        return badRequest("canCode нь true/false байна.");
      }

      checks.push(canAssignGroups(actor, target));
      patch.canCode = body.canCode;
    }

    if (body.canWordPost !== undefined) {
      if (typeof body.canWordPost !== "boolean") {
        return badRequest("canWordPost нь true/false байна.");
      }

      checks.push(canAssignGroups(actor, target));
      patch.canWordPost = body.canWordPost;
    }

    if (Object.keys(patch).length === 1) {
      return badRequest("Өөрчлөх талбар заагаагүй байна.");
    }

    const denied = checks.find((check) => !check.allowed);
    if (denied && !denied.allowed) return forbidden(denied.reason);

    // MySQL нь UPDATE ... RETURNING дэмждэггүй — засаад буцааж уншина
    await db.update(users).set(patch).where(eq(users.uid, uid));

    const [updated] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    // Firebase токен доторх хуулбарыг шинэчилнэ — Storage-ийн дүрэм үүнийг
    // харна. MySQL аль хэдийн бичигдсэн тул амжилтгүй болсон ч буцаахгүй.
    if (updated) {
      await syncUserClaims(updated.uid, {
        role: asRole(updated.role),
        status: (updated.status ?? "pending") as UserStatus,
      });
    }

    // Аймаг, эрх, төлөв өөрчлөгдвөл Google Docs/Sheets баримтын эрхийг дахин
    // тооцно — аймгаасаа гарсан хүний засах эрх хаагдаж, Drive-д нь харагдахаа болино.
    if (patch.aimags !== undefined || patch.role !== undefined || patch.status !== undefined) {
      await syncMemberDocAccess(uid).catch((error) =>
        console.error("Баримтын эрхийг шинэчилж чадсангүй:", error)
      );
    }

    // Мэдэгдэл илгээх эрх өөрчлөгдвөл тэр хүнд шууд мэдэгдэнэ. Push ирмэгц
    // клиент профайлаа дахин уншдаг тул цэс нь 60 секундын шалгалтыг
    // хүлээлгүй тэр даруй шинэчлэгдэнэ. Админд эрх нь үргэлж нээлттэй тул
    // түүнд мэдэгдэх утгагүй.
    if (
      updated &&
      patch.canNotify !== undefined &&
      patch.canNotify !== (targetRow.canNotify ?? false) &&
      !isAdminRole(asRole(updated.role))
    ) {
      await notifyUsers(
        [updated.uid],
        updated.canNotify
          ? {
              title: "Мэдэгдэл илгээх эрх нээгдлээ",
              body: "Та одоо аймаг эсвэл тодорхой хүн рүү мэдэгдэл илгээж болно.",
              url: "/admin/notifications",
            }
          : {
              title: "Мэдэгдэл илгээх эрх хаагдлаа",
              body: "Таны мэдэгдэл илгээх эрхийг админ хаалаа.",
            },
        actor.uid
      );
    }

    return NextResponse.json({ user: updated });
  } catch (error) {
    return serverError(error, "Хэрэглэгчийг шинэчлэхэд алдаа гарлаа");
  }
}

/**
 * Хэрэглэгчийг бүрмөсөн устгана — Postgres дэх мөр ба Firebase бүртгэл.
 *
 * Төлөв солихтой ижил шатлал: өөрийгөө биш, зөвхөн өөрөөсөө доогуур эрхтэйг
 * (супер админ бол хэнийг ч), сүүлчийн идэвхтэй супер админыг хэзээ ч биш.
 * Хүүхэд, төхөөрөмж, мэдэгдэл нь FK cascade-аар дагаж устна; даалгавар,
 * ээлжийн хуваарь эзэнгүй болно; эргэлт, гүйлгээ зэрэг түүх хэвээр үлдэнэ.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const result = await requireAdmin(request);
  if ("error" in result) return result.error;

  const { uid } = await context.params;
  const actor = toActor(result.caller);

  try {
    const [targetRow] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!targetRow) {
      return NextResponse.json({ error: "Хэрэглэгч олдсонгүй." }, { status: 404 });
    }

    const target: Target = { uid: targetRow.uid, role: asRole(targetRow.role) };
    const activeSupers = await activeSuperCounter()();

    const denied = [
      canChangeStatus(actor, target),
      keepsLastSuper(target, activeSupers, { nextStatus: "blocked" }),
    ].find((check) => !check.allowed);
    if (denied && !denied.allowed) return forbidden(denied.reason);

    await db.delete(users).where(eq(users.uid, uid));

    // Устгагдсан гишүүний Google Docs/Sheets эрхийг бүгдийг хаана
    await syncMemberDocAccess(uid).catch((error) =>
      console.error("Баримтын эрхийг цуцалж чадсангүй:", error)
    );

    // Firebase бүртгэлийг ч устгана — эс бөгөөс тэр хүн дахин нэвтрэхэд
    // "профайлгүй" гэж шинэ мөр (pending) үүснэ. Сан аль хэдийн цэвэрлэгдсэн
    // тул энд алдаа гарсан ч устгалыг буцаахгүй.
    const auth = adminAuth() as { deleteUser?: (uid: string) => Promise<void> };
    if (typeof auth.deleteUser === "function") {
      await auth.deleteUser(uid).catch((error: { code?: string }) => {
        if (error?.code !== "auth/user-not-found") {
          console.error("Firebase бүртгэлийг устгаж чадсангүй:", error);
        }
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error, "Хэрэглэгчийг устгахад алдаа гарлаа");
  }
}
