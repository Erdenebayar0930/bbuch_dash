/** Тахилт дахь чуулганы итгэгчдийн бүртгэлийн ангилал ба талбарын дүрэм */

export const BELIEVER_CATEGORIES = [
  { key: "adults", label: "Насанд хүрэгсэд" },
  { key: "youth", label: "Өсвөр" },
  { key: "children", label: "Хүүхэд" },
] as const;

export type BelieverCategory = (typeof BELIEVER_CATEGORIES)[number]["key"];

export const isBelieverCategory = (value: unknown): value is BelieverCategory =>
  BELIEVER_CATEGORIES.some((item) => item.key === value);

export const categoryLabel = (key: string) =>
  BELIEVER_CATEGORIES.find((item) => item.key === key)?.label ?? key;

/** Холбоо барих хүний мэдээлэл зөвхөн хүүхдэд */
export const needsContact = (category: string) => category === "children";

/** Холбоо барих хүн — хүүхдийн юу болох (сонголт, гараар бичиж ч болно) */
export const CONTACT_RELATIONS = ["Ээж", "Аав", "Эмээ", "Өвөө", "Асран хамгаалагч"];

export type BelieverInput = {
  category: BelieverCategory;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: "" | "male" | "female";
  phone: string;
  address: string;
  contactName: string;
  contactRelation: string;
  contactPhone: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Утас — цифр, зай, +, -, () л; 6–15 цифр */
const PHONE = /^[+\d][\d\s()-]{4,20}$/;

const text = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Клиент ба сервер хоёулаа ашиглана — алдааг монголоор буцаана */
export function readBeliever(raw: unknown): { ok: true; value: BelieverInput } | { ok: false; error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  if (!isBelieverCategory(body.category)) return { ok: false, error: "Ангилал буруу байна." };

  const value: BelieverInput = {
    category: body.category,
    lastName: text(body.lastName, 100),
    firstName: text(body.firstName, 100),
    birthDate: text(body.birthDate, 10),
    gender: body.gender === "male" || body.gender === "female" ? body.gender : "",
    phone: text(body.phone, 32),
    address: text(body.address, 500),
    contactName: "",
    contactRelation: "",
    contactPhone: "",
  };

  if (!value.firstName) return { ok: false, error: "Нэр оруулна уу." };
  if (value.birthDate) {
    const date = new Date(`${value.birthDate}T00:00:00Z`);
    if (!DATE.test(value.birthDate) || Number.isNaN(date.getTime()) || date > new Date()) {
      return { ok: false, error: "Төрсөн огноо буруу байна (ОООО-СС-ӨӨ)." };
    }
  }
  if (value.phone && !PHONE.test(value.phone)) return { ok: false, error: "Утасны дугаар буруу байна." };

  if (needsContact(value.category)) {
    value.contactName = text(body.contactName, 200);
    value.contactRelation = text(body.contactRelation, 50);
    value.contactPhone = text(body.contactPhone, 32);
    if (!value.contactName) return { ok: false, error: "Холбоо барих хүний нэрийг оруулна уу." };
    if (!value.contactPhone) return { ok: false, error: "Холбоо барих хүний утсыг оруулна уу." };
    if (!PHONE.test(value.contactPhone)) return { ok: false, error: "Холбоо барих хүний утас буруу байна." };
  }

  return { ok: true, value };
}

/** Төрсөн огнооноос нас (бүтэн жилээр), огноо байхгүй бол null */
export function ageOf(birthDate: string, today = new Date()): number | null {
  if (!DATE.test(birthDate)) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  return age >= 0 ? age : null;
}
