import "server-only";

import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { devices, users } from "@/lib/db/schema";
import { adminAuth } from "@/lib/firebaseAdmin";
import { asRole, canManageCoding, canSendNotifications, isAdminRole, isSuperRole } from "@/lib/permissions";
import { DEV_ADMIN, DEV_AUTH_BYPASS, DEV_BYPASS_TOKEN } from "@/lib/devAuth";
import { backfillClaimsIfStale } from "./claims";

import type { NextRequest } from "next/server";
import type { UserRow } from "@/lib/db/schema";
import type { Actor, UserStatus } from "@/lib/permissions";

export type Caller = {
  uid: string;
  email: string;
  /** Postgres дэх бүртгэл — анх бүртгүүлж буй хэрэглэгчид байхгүй байж болно */
  user: UserRow | null;
};

export { isAdminRole, isSuperRole };

/** Эрхийн шалгалтад дамжуулах хэлбэрт буулгана. */
export const toActor = (caller: Caller): Actor => ({
  uid: caller.uid,
  role: asRole(caller.user?.role),
});

/**
 * Сервер талын дэд бүтэц ажиллахгүй байна — токен буруу гэсэн үг БИШ.
 *
 * Энэ ялгаа чухал: хоёуланг нь нэг дор барьж "нэвтрээгүй" гэж хариулбал
 * өгөгдлийн сан унасан үед хэрэглэгчид "та нэвтрээгүй байна" гэж ХУДАЛ
 * хэлж, жинхэнэ шалтгааныг бүрэн нуудаг.
 */
export class ServiceUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Сервер өгөгдлийн сан руу хандаж чадсангүй.");
    this.name = "ServiceUnavailableError";
    this.cause = cause;
  }
}

/**
 * Authorization: Bearer <idToken> толгойг Firebase-ээр шалгаж,
 * MySQL дэх бүртгэлтэй нь хамт буцаана.
 *
 * `null` = токен байхгүй эсвэл хүчингүй (жинхэнэ эрхийн алдаа).
 * `ServiceUnavailableError` шидэгдэнэ = токен ЗӨВ байсан ч сангаас уншиж
 * чадсангүй. Дуудагч эдгээрийг ялгаж, 401 болон 503-ыг зөв буцаана.
 */
export async function getCaller(request: NextRequest): Promise<Caller | null> {
  const header = request.headers.get("authorization") ?? "";
  const idToken = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!idToken) return null;

  if (DEV_AUTH_BYPASS && idToken === DEV_BYPASS_TOKEN) {
    return getDevCaller();
  }

  let decoded;

  try {
    decoded = await adminAuth().verifyIdToken(idToken);
  } catch (error) {
    console.warn("ID token шалгахад алдаа гарлаа:", error);
    return null;
  }

  // Мөр байхгүй бол ЭНД үүсгэхгүй — бүртгэлийг зөвхөн /api/auth/register
  // үүсгэнэ. Тэр route нь анхны хэрэглэгчийг super/active, бусдыг
  // user/pending болгодог. Энд авто-үүсгэвэл тэр шатлал бүхэлдээ тойрогдож,
  // Firebase дээр бүртгүүлсэн хэн ч шууд идэвхтэй эрх авна.
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    // Токен доторх эрхийн хуулбарыг MySQL-тэй тааруулна. Firebase Storage-ийн
    // дүрэм ЗӨВХӨН токеныг харж чаддаг тул энэ хуулбар шинэ байх ёстой.
    // Хүлээхгүй (await хийхгүй): хэрэглэгчийн хүсэлтийг Firebase-ийн хариу
    // хүлээлгэх шалтгаан байхгүй бөгөөд амжилтгүй болсон ч API-ийн эрх нь
    // доорх MySQL мөрөөр шийдэгдэнэ.
    if (user) {
      void backfillClaimsIfStale(decoded, {
        role: asRole(user.role),
        status: (user.status ?? "pending") as UserStatus,
      });
    }

    return {
      uid: decoded.uid,
      email: decoded.email ?? user?.email ?? "",
      user: user ?? null,
    };
  } catch (error) {
    // Токен зөв байсан — буруутай нь сан. 401 буцаах нь худал мэдээлэл болно.
    throw new ServiceUnavailableError(error);
  }
}

/**
 * Локал нэвтрэлтгүй горим (@see lib/devAuth.ts).
 *
 * Сан холбогдсон бол түүн доторх эхний идэвхтэй супер админаар ажиллана —
 * `created_by` зэрэг users руу заасан холбоос жинхэнэ мөртэй таарна.
 * Сан байхгүй/хоосон бол санах ойн хуурамч супер админ буцаана.
 */
async function getDevCaller(): Promise<Caller> {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.role, "super"), eq(users.status, "active")))
      .limit(1);
    if (user) return { uid: user.uid, email: user.email, user };
  } catch (error) {
    console.warn("[dev-auth] Сан руу хандаж чадсангүй — хуурамч админ ашиглана:", error instanceof Error ? error.message : error);
  }

  const user = {
    uid: DEV_ADMIN.uid,
    email: DEV_ADMIN.email,
    firstName: DEV_ADMIN.first_name,
    lastName: DEV_ADMIN.last_name,
    role: DEV_ADMIN.role,
    status: DEV_ADMIN.status,
    aimags: [],
    callings: [],
    canNotify: true,
    canCode: true,
    canWordPost: true,
  } as unknown as UserRow;

  return { uid: DEV_ADMIN.uid, email: DEV_ADMIN.email, user };
}

/**
 * `getCaller`-ыг дуудаад дэд бүтцийн гэмтлийг 503 болгож хувиргана.
 *
 * Route бүр try/catch бичихээс сэргийлж нэг дор баглав.
 */
export async function getCallerOrResponse(
  request: NextRequest
): Promise<{ caller: Caller | null } | { error: NextResponse }> {
  try {
    return { caller: await getCaller(request) };
  } catch (error) {
    if (error instanceof ServiceUnavailableError) {
      return { error: serviceUnavailable(error) };
    }
    throw error;
  }
}

/**
 * User-Agent-аас "Chrome 120 · Windows · 1920x1080" маягийн танигдах нэр
 * гаргана. Жинхэнэ компьютерийн нэрийг (Windows hostname) хөтөч ямар ч
 * сайтад ил гаргадаггүй тул авах боломжгүй — оронд нь ялгах чадвар өндөр
 * дэлгэрэнгүй мэдээллийг (хувилбарын дугаар, дэлгэцийн нягтрал) ашиглана.
 * Эрэмбэ чухал: Edge/Opera-ийн UA дотор "Chrome/" токен ч байдаг тул тэднийг
 * эхэлж шалгана.
 */
function labelFromUserAgent(
  userAgent: string | null,
  screenSize: string | null
): string {
  if (!userAgent) return "Тодорхойгүй төхөөрөмж";

  const browserPatterns: Array<[RegExp, string]> = [
    [/Edg\/([\d.]+)/, "Edge"],
    [/OPR\/([\d.]+)/, "Opera"],
    [/Firefox\/([\d.]+)/, "Firefox"],
    [/Chrome\/([\d.]+)/, "Chrome"],
    [/Version\/([\d.]+).*Safari\//, "Safari"],
  ];

  let browser = "Хөтөч";
  let version = "";

  for (const [pattern, name] of browserPatterns) {
    const match = userAgent.match(pattern);
    if (match) {
      browser = name;
      version = match[1].split(".")[0];
      break;
    }
  }

  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /Mac OS X/.test(userAgent)
      ? "macOS"
      : /Android/.test(userAgent)
        ? "Android"
        : /iPhone|iPad/.test(userAgent)
          ? "iOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "";

  // Зөвхөн "1920x1080" маягийн утгыг зөвшөөрнө — толгойгоор дурын өгөгдөл
  // ирж болох тул хадгалахаас өмнө хэлбэрийг нь шалгана
  const validScreenSize =
    screenSize && /^\d{2,5}x\d{2,5}$/.test(screenSize) ? screenSize : null;

  return (
    [version ? `${browser} ${version}` : browser, os, validScreenSize]
      .filter(Boolean)
      .join(" · ") || "Тодорхойгүй төхөөрөмж"
  );
}

/**
 * `X-Device-Id`-ээр төхөөрөмжийг таньж идэвхтэй эсэхийг шалгана.
 *
 * Толгой байхгүй бол (хуучин клиент, гараар илгээсэн хүсэлт) шалгалтгүй
 * өнгөрнө — device tracking нь нэмэлт хамгаалалт, цорын ганц гарц биш.
 * Шинэ төхөөрөмж анх удаа ирэхэд идэвхтэй байдлаар автоматаар бүртгэгдэнэ:
 * Firebase аль хэдийн нэвтрүүлсэн тул энд зөвшөөрлийн дараалал биш, харин
 * дараа нь тодорхой төхөөрөмжийг зайнаас хаах боломж чухал юм.
 */
async function checkDevice(
  uid: string,
  request: NextRequest
): Promise<string | null> {
  const deviceId = request.headers.get("x-device-id");
  if (!deviceId) return null;

  const [existing] = await db
    .select()
    .from(devices)
    .where(and(eq(devices.uid, uid), eq(devices.deviceId, deviceId)))
    .limit(1);

  if (!existing) {
    const userAgent = request.headers.get("user-agent") ?? "";
    const screenSize = request.headers.get("x-screen-size");
    await db.insert(devices).values({
      uid,
      deviceId,
      label: labelFromUserAgent(userAgent, screenSize),
      userAgent,
    });
    return null;
  }

  if (!existing.active) return "device-blocked";

  // Хүлээхгүй: сүүлд харагдсан огноо хариултыг удаашруулах шалтгаан биш
  void db
    .update(devices)
    .set({ lastSeenAt: new Date() })
    .where(eq(devices.id, existing.id));

  return null;
}

/** Нэвтэрсэн бөгөөд идэвхтэй хэрэглэгч эсэхийг шаардана. */
export async function requireActiveUser(request: NextRequest) {
  const result = await getCallerOrResponse(request);

  if ("error" in result) return result;

  const { caller } = result;

  if (!caller) {
    return { error: unauthorized() } as const;
  }

  if (!caller.user) {
    return {
      error: forbidden("Таны бүртгэл олдсонгүй.", "no-profile"),
    } as const;
  }

  if (caller.user.status !== "active") {
    // Төлөвийг код руу оруулснаар клиент "хаагдсан" эсвэл "хүлээгдэж буй"
    // гэдгийг ялгаж, зөв тайлбартай хуудас руу гаргана
    return {
      error: forbidden(
        "Таны бүртгэл идэвхгүй байна.",
        `account-${caller.user.status}`
      ),
    } as const;
  }

  // Dev горимд төхөөрөмжийн бүртгэлийг алгасна — сан байхгүй байж болно
  const deviceBlockCode = DEV_AUTH_BYPASS ? null : await checkDevice(caller.uid, request);
  if (deviceBlockCode) {
    return {
      error: forbidden(
        "Энэ төхөөрөмжийн хандалтыг хаасан байна.",
        deviceBlockCode
      ),
    } as const;
  }

  return { caller } as const;
}

/** Идэвхтэй админ (admin | super) эсэхийг шаардана. */
export async function requireAdmin(request: NextRequest) {
  const result = await requireActiveUser(request);

  if ("error" in result) return result;

  if (!isAdminRole(result.caller.user?.role)) {
    return { error: forbidden("Зөвхөн админ хийх боломжтой үйлдэл.") } as const;
  }

  return result;
}

/**
 * Мэдэгдэл илгээх эрхтэй эсэхийг шаардана — админ/супер, эсвэл админаас
 * `canNotify` эрх авсан энгийн хэрэглэгч.
 */
export async function requireNotifier(request: NextRequest) {
  const result = await requireActiveUser(request);

  if ("error" in result) return result;

  if (!canSendNotifications(result.caller.user?.role, result.caller.user?.canNotify)) {
    return { error: forbidden("Мэдэгдэл илгээх эрхгүй байна.") } as const;
  }

  return result;
}

/**
 * Эд хөрөнгийн Кодчилол удирдах эрхийг шаардана — админ/супер, эсвэл
 * админаас `canCode` эрх авсан хэрэглэгч.
 */
export async function requireCoder(request: NextRequest) {
  const result = await requireActiveUser(request);

  if ("error" in result) return result;

  if (!canManageCoding(result.caller.user?.role, result.caller.user?.canCode)) {
    return { error: forbidden("Кодчилол удирдах эрхгүй байна. Админаас эрх авна уу.") } as const;
  }

  return result;
}

/**
 * Тухайн аймагт харьяалагдах эсэхийг шаардана.
 *
 * Админ ба super бүх аймагт нэвтэрнэ — тэд бүхнийг хянадаг. Цэс нуух нь
 * зөвхөн UI; жинхэнэ хаалт нь ЭНЭ функц: хаягаар нь шууд орсон ч, API руу
 * гараар хүсэлт явуулсан ч аймгийн гишүүн биш бол өгөгдөл гарахгүй.
 */
export async function requireAimag(
  request: NextRequest,
  /** Нэг аймаг, эсвэл аль нэгд нь харьяалагдахад хангалттай жагсаалт */
  aimag: string | readonly string[]
) {
  const result = await requireActiveUser(request);

  if ("error" in result) return result;
  if (isAdminRole(result.caller.user?.role)) return result;

  const aimags = result.caller.user?.aimags ?? [];
  const allowed = typeof aimag === "string" ? [aimag] : aimag;

  if (!allowed.some((item) => aimags.includes(item))) {
    return {
      error: forbidden("Энэ хэсэг таны харьяалагдах аймагт хамаарахгүй."),
    } as const;
  }

  return result;
}

/** Зөвхөн супер админ — эрх олгох зэрэг шатлал өөрчлөх үйлдэлд. */
export async function requireSuper(request: NextRequest) {
  const result = await requireActiveUser(request);

  if ("error" in result) return result;

  if (!isSuperRole(result.caller.user?.role)) {
    return {
      error: forbidden("Зөвхөн супер админ хийх боломжтой үйлдэл."),
    } as const;
  }

  return result;
}

export const unauthorized = () =>
  NextResponse.json({ error: "Нэвтрээгүй байна." }, { status: 401 });

/**
 * 503 — сервер түр ажиллахгүй.
 *
 * 401 БИШ гэдэг нь чухал: apiClient нь 403-д л сессийг тасалдаг тул хэрэглэгч
 * гарахгүй, харин юу болсныг ил хэлнэ. Сан сэргэмэгц дараагийн шалгалт
 * өөрөө амжилттай болно.
 */
export const serviceUnavailable = (error: unknown) => {
  console.error("Өгөгдлийн сан руу хандаж чадсангүй:", error);

  return NextResponse.json(
    {
      error:
        "Сервер өгөгдлийн сан руу хандаж чадсангүй. Түр хүлээгээд дахин оролдоно уу.",
      code: "service-unavailable",
    },
    {
      status: 503,
      // Дахин оролдох хугацааг ил хэлнэ — хөтөч, хяналтын хэрэгслүүд хүндэтгэнэ
      headers: { "Retry-After": "5" },
    }
  );
};

/**
 * Алдаа нь ТҮР ЗУУРЫН хэт ачаалал мөн үү (кодын алдаа биш).
 *
 * ЯАГААД ХЭРЭГТЭЙ ВЭ: холболтын дараалал дүүрэхэд ялгаж танихгүй бол энэ
 * нь 500 болж буцна: клиент "апп эвдэрсэн" гэж ойлгоод дахин оролдохгүй,
 * лог нь жинхэнэ програмын алдаануудтай холилдоно. Бодит байдал дээр энэ
 * нь зүгээр л "одоо завгүй байна" гэсэн үг — хэдхэн секундын дараа өөрөө
 * засагдана.
 *
 * Кодууд нь Postgres (`pg` драйвер)-ийн SQLSTATE — холболт хэтэрсэн
 * (`53300`), сервер бэлэн биш (`57P03`) гэх мэт.
 */
const OVERLOAD_CODES = new Set([
  "53300", // too_many_connections
  "53400", // configuration_limit_exceeded
  "57P03", // cannot_connect_now
  "ETIMEDOUT",
]);

export function isOverloadError(error: unknown): boolean {
  if (!error) return false;

  const code = (error as { code?: string }).code;
  if (code && OVERLOAD_CODES.has(code)) return true;

  const message = error instanceof Error ? error.message : String(error);
  return message.includes("Queue limit reached");
}

/**
 * `code` нь клиентэд зориулсан машин уншигдах шалтгаан.
 * "account-blocked" | "account-pending" | "no-profile" гэсэн кодууд ирвэл
 * apiClient сессийг шууд таслана — эрх хаагдсан хэрэглэгч үлдэхгүй.
 */
export const forbidden = (message = "Эрх хүрэлцэхгүй.", code?: string) =>
  NextResponse.json({ error: message, code }, { status: 403 });

export const badRequest = (message: string) =>
  NextResponse.json({ error: message }, { status: 400 });

/**
 * 500 — дотоод алдаа. Клиентэд ЗӨВХӨН `fallback` тайлбарыг буцаана.
 *
 * ⚠ Өмнө нь `error.message`-ийг шууд буцаадаг байв. Drizzle нь SQL алдааг
 * "Failed query: select `users`.`uid` … from `users` where …" гэсэн бүтэн
 * асуулгатай нь боож шиддэг тул халдагч зориудаар алдаа үүсгээд хүснэгт,
 * баганы нэр, холболтын мэдээллийг цуглуулж, өгөгдлийн сангийн бүтцийг
 * зурж авах боломжтой байсан. Дэлгэрэнгүй нь серверийн лог руу л явна.
 */
export const serverError = (error: unknown, fallback: string) => {
  /**
   * Хэт ачааллыг 500 биш 503 болгоно. Хоёрын ялгаа хэрэглэгчид ч, лог
   * шинжлэхэд ч чухал: 500 = "энэ хүсэлт хэзээ ч ажиллахгүй", 503 = "одоо
   * завгүй, дахин оролдоорой".
   */
  if (isOverloadError(error)) return serviceUnavailable(error);

  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
};
