/**
 * ЛОКАЛ ХӨГЖҮҮЛЭЛТИЙН нэвтрэлтгүй горим — супер админаар шууд орно.
 *
 * Хоёр нөхцөл ЗЭРЭГ биелэх ёстой:
 *   1. `next dev` (NODE_ENV=development) — `next build` үргэлж production
 *      тул прод дээр энэ утга build үедээ `false` болж, код бүхэлдээ хасагдана.
 *   2. `.env.local` дотор `NEXT_PUBLIC_DEV_AUTH_BYPASS=1`.
 *
 * Сервер нь `Bearer dev-bypass` токеныг зөвхөн энэ горимд хүлээн авна.
 */
export const DEV_AUTH_BYPASS =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_DEV_AUTH_BYPASS === "1";

export const DEV_BYPASS_TOKEN = "dev-bypass";

export const DEV_ADMIN = {
  uid: "dev-local-admin",
  email: "dev@localhost",
  first_name: "Dev",
  last_name: "Admin",
  role: "super",
  status: "active",
} as const;
