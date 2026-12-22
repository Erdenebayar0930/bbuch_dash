"use client";

import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";

import { apiFetch } from "./apiClient";
import { auth } from "./firebase";
import { asRole, type UserRole, type UserStatus } from "./permissions";

export type { UserRole, UserStatus };

export type AppUser = {
  uid: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  position: string;
  /** Firebase Storage дахь профайл зургийн URL — байхгүй бол хоосон мөр */
  photo_url: string;

  /** Чуулган — зөвхөн админ оноодог, хэрэглэгчид харагдана */
  callings: string[];
  aimags: string[];
  /** YYYY-MM-DD, хоосон бол хүлээж аваагүй */
  holy_spirit_baptism_date: string;
  water_baptism_date: string;

  /** Хувийн */
  /** YYYY-MM-DD */
  birth_date: string;
  /** male | female | "" */
  gender: string;
  ethnicity: string;
  /** Угсаа гарвал — өвөө эмээ нарын ургийн овог */
  lineage_father_father: string;
  lineage_father_mother: string;
  lineage_mother_father: string;
  lineage_mother_mother: string;
  /** Өөрийн угсаа гарвал */
  lineage_self: string;
  /** Ярьдаг хэлнүүд */
  languages: string[];
  /** Тоглодог хөгжмийн зэмсгүүд */
  instruments: string[];
  birthplace: string;
  /** Аавын нутаг, ээжийн нутаг */
  father_homeland: string;
  mother_homeland: string;
  mbti: string;
  /** Сонгосон хайрын хэл бүр оноотойгоо: { words: 12, touch: 5 } */
  love_languages: Record<string, number>;
  /** Сонгосон темперамент бүр оноотойгоо: { sanguine: 12, choleric: 8 } */
  temperaments: Record<string, number>;
  occupation: string;
  has_car: boolean;
  car_plate: string;

  /** Гэр бүл */
  spouse_name: string;
  spouse_birth_date: string;

  role: UserRole;
  status: UserStatus;
  /** Админ бус ч мэдэгдэл илгээх эрх авсан эсэх (зөвхөн админ оноодог) */
  can_notify: boolean;
  /** Эд хөрөнгийн Кодчилол удирдах эрх */
  can_code: boolean;
  /** Үгийн үйлчлэлд нийтлэл оруулах эрх */
  can_word_post: boolean;
  createdAt: Date | null;
};

/** Postgres-ээс ирэх мөр (camelCase) */
export type UserRow = {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  position: string;
  photoUrl: string | null;
  callings: string[] | null;
  aimags: string[] | null;
  holySpiritBaptismDate: string | null;
  waterBaptismDate: string | null;
  birthDate: string | null;
  gender: string | null;
  ethnicity: string | null;
  lineageFatherFather?: string | null;
  lineageFatherMother?: string | null;
  lineageMotherFather?: string | null;
  lineageMotherMother?: string | null;
  lineageSelf?: string | null;
  languages?: string[] | null;
  instruments?: string[] | null;
  birthplace: string | null;
  fatherHomeland?: string | null;
  motherHomeland?: string | null;
  mbti: string | null;
  loveLanguages: Record<string, number> | null;
  temperaments: Record<string, number> | null;
  occupation: string | null;
  hasCar: boolean | null;
  carPlate: string | null;
  spouseName: string | null;
  spouseBirthDate: string | null;
  role: string;
  status: string;
  canNotify: boolean | null;
  canCode?: boolean | null;
  canWordPost?: boolean | null;
  createdAt: string | null;
};

/** API-аас ирсэн мөрийг апп дотор хэрэглэдэг хэлбэрт буулгана */
export function toAppUser(row: UserRow): AppUser {
  return {
    uid: row.uid,
    email: row.email ?? "",
    first_name: row.firstName ?? "",
    last_name: row.lastName ?? "",
    phone: row.phone ?? "",
    position: row.position ?? "",
    photo_url: row.photoUrl ?? "",
    callings: Array.isArray(row.callings) ? row.callings : [],
    aimags: Array.isArray(row.aimags) ? row.aimags : [],
    holy_spirit_baptism_date: row.holySpiritBaptismDate ?? "",
    water_baptism_date: row.waterBaptismDate ?? "",
    birth_date: row.birthDate ?? "",
    gender: row.gender ?? "",
    ethnicity: row.ethnicity ?? "",
    lineage_father_father: row.lineageFatherFather ?? "",
    lineage_father_mother: row.lineageFatherMother ?? "",
    lineage_mother_father: row.lineageMotherFather ?? "",
    lineage_mother_mother: row.lineageMotherMother ?? "",
    lineage_self: row.lineageSelf ?? "",
    languages: Array.isArray(row.languages) ? row.languages : [],
    instruments: Array.isArray(row.instruments) ? row.instruments : [],
    birthplace: row.birthplace ?? "",
    father_homeland: row.fatherHomeland ?? "",
    mother_homeland: row.motherHomeland ?? "",
    mbti: row.mbti ?? "",
    love_languages: row.loveLanguages ?? {},
    temperaments: row.temperaments ?? {},
    occupation: row.occupation ?? "",
    has_car: row.hasCar ?? false,
    car_plate: row.carPlate ?? "",
    spouse_name: row.spouseName ?? "",
    spouse_birth_date: row.spouseBirthDate ?? "",
    role: asRole(row.role),
    status: (row.status ?? "active") as UserStatus,
    can_notify: row.canNotify ?? false,
    can_code: row.canCode ?? false,
    can_word_post: row.canWordPost ?? false,
    createdAt: row.createdAt ? new Date(row.createdAt) : null,
  };
}

/** Системд админ бүртгэгдсэн эсэх (нэвтрэхгүйгээр уншина). */
export async function hasAdmin(): Promise<boolean> {
  const data = await apiFetch<{ hasAdmin: boolean }>("/api/auth/register", {
    auth: false,
  });
  return data.hasAdmin;
}

export type RegisterInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
};

export type RegisterResult = {
  uid: string;
  role: UserRole;
  status: UserStatus;
  /** Энэ хэрэглэгч системийн анхны админ болсон эсэх */
  isFirstAdmin: boolean;
};

/**
 * Шинэ хэрэглэгч бүртгэнэ.
 *
 * Аутентикац Firebase Auth дээр үлдсэн — бүртгэл үүсгээд, түүний ID token-оор
 * /api/auth/register рүү хандаж Postgres дэх мөрийг үүсгэнэ. Эрх/төлөвийг
 * сервер тал шийднэ (анхны хэрэглэгч → super/active, бусад → user/pending).
 */
export async function registerUser(input: RegisterInput): Promise<RegisterResult> {
  const email = input.email.trim().toLowerCase();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();

  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    input.password
  );
  const firebaseUser = credential.user;

  try {
    const result = await apiFetch<{
      user: UserRow;
      isFirstAdmin: boolean;
    }>("/api/auth/register", {
      method: "POST",
      body: { firstName, lastName, phone: input.phone?.trim() ?? "", email },
    });

    const displayName = [firstName, lastName].filter(Boolean).join(" ");
    if (displayName) {
      await updateProfile(firebaseUser, { displayName }).catch(() => {
        // Профайлын нэр бичигдэхгүй байсан ч бүртгэл амжилттай гэж үзнэ
      });
    }

    await sendEmailVerification(firebaseUser).catch((error) => {
      console.warn("Имэйл баталгаажуулах холбоос илгээхэд алдаа гарлаа:", error);
    });

    const user = toAppUser(result.user);

    return {
      uid: user.uid,
      role: user.role,
      status: user.status,
      isFirstAdmin: result.isFirstAdmin,
    };
  } catch (error) {
    // Postgres бичилт бүтэлгүйтвэл эзэнгүй auth бүртгэл үлдээхгүй
    await cleanupOrphanAuthUser(firebaseUser);
    throw error;
  }
}

async function cleanupOrphanAuthUser(firebaseUser: FirebaseUser) {
  try {
    await firebaseUser.delete();
  } catch (error) {
    console.error("Дутуу бүртгэлийг цэвэрлэж чадсангүй:", error);
  }
}

/** Нэвтэрсэн хэрэглэгчийн профайл (Postgres дэх мөр). */
export async function getCurrentUser(): Promise<AppUser | null> {
  const data = await apiFetch<{ user: UserRow | null }>("/api/users/me");
  return data.user ? toAppUser(data.user) : null;
}

/**
 * Firebase дээр бүртгэлтэй боловч Postgres-д мөргүй хэрэглэгчийн мөрийг үүсгэнэ.
 *
 * Бааз шинээр үүссэн/цэвэрлэгдсэн үед (жишээ нь локал хөгжүүлэлт, шилжилт)
 * хуучин Firebase бүртгэлээр нэвтэрсэн хүн "no-profile"-оор гарч, дахин
 * бүртгүүлэх гэвэл имэйл нь Firebase-д аль хэдийн байгаа тул бас чадахгүй —
 * гацаа үүсдэг. Эрх/төлөвийг сервер шийднэ (анхны → super/active, бусад → pending).
 */
export async function ensureCurrentUserProfile(): Promise<AppUser | null> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser) return null;

  const [firstName = "", ...rest] = (firebaseUser.displayName ?? "").trim().split(/\s+/);

  const data = await apiFetch<{ user: UserRow | null }>("/api/auth/register", {
    method: "POST",
    body: {
      firstName,
      lastName: rest.join(" "),
      phone: firebaseUser.phoneNumber ?? "",
      email: firebaseUser.email ?? "",
    },
  });

  return data.user ? toAppUser(data.user) : null;
}

/** Өөрийн профайлаа шинэчилнэ. */
export async function updateCurrentUser(patch: {
  firstName?: string;
  lastName?: string;
  phone?: string;
  position?: string;
  /** Firebase Storage-ийн URL, эсвэл зургийг авахын тулд хоосон мөр */
  photoUrl?: string;
  /** YYYY-MM-DD, эсвэл хоосон */
  birthDate?: string;
  gender?: string;
  ethnicity?: string;
  lineageFatherFather?: string;
  lineageFatherMother?: string;
  lineageMotherFather?: string;
  lineageMotherMother?: string;
  languages?: string[];
  instruments?: string[];
  birthplace?: string;
  fatherHomeland?: string;
  motherHomeland?: string;
  /** YYYY-MM-DD, эсвэл хоосон */
  holySpiritBaptismDate?: string;
  /** YYYY-MM-DD, эсвэл хоосон */
  waterBaptismDate?: string;
  mbti?: string;
  /** Сонгосон хайрын хэл бүр оноотойгоо; сонгоогүйг огт оруулахгүй */
  loveLanguages?: Record<string, number>;
  /** Сонгосон темперамент бүр оноотойгоо; сонгоогүйг огт оруулахгүй */
  temperaments?: Record<string, number>;
  occupation?: string;
  hasCar?: boolean;
  carPlate?: string;
  spouseName?: string;
  /** YYYY-MM-DD, эсвэл хоосон */
  spouseBirthDate?: string;
}): Promise<AppUser> {
  const data = await apiFetch<{ user: UserRow }>("/api/users/me", {
    method: "PATCH",
    body: patch,
  });
  return toAppUser(data.user);
}

/** Гэр бүлийн бүртгэл дэх нэг хүүхэд */
export type Child = {
  /** Шинэ мөр дээр серверээс ирээгүй тул түр id байж болно */
  id: string;
  name: string;
  /** YYYY-MM-DD, эсвэл хоосон */
  birthDate: string;
  /** male | female | "" */
  gender: string;
};

type ChildRow = {
  id: string;
  name: string;
  birthDate: string | null;
  gender: string | null;
};

const toChild = (row: ChildRow): Child => ({
  id: row.id,
  name: row.name ?? "",
  birthDate: row.birthDate ?? "",
  gender: row.gender ?? "",
});

/** Өөрийн хүүхдийн бүртгэлийг уншина. */
export async function getChildren(): Promise<Child[]> {
  const data = await apiFetch<{ children: ChildRow[] }>("/api/users/me/children");
  return (data.children ?? []).map(toChild);
}

/** Хүүхдийн бүртгэлийг бүхэлд нь солино. */
export async function saveChildren(list: Child[]): Promise<Child[]> {
  const data = await apiFetch<{ children: ChildRow[] }>(
    "/api/users/me/children",
    {
      method: "PUT",
      body: {
        children: list.map(({ name, birthDate, gender }) => ({
          name,
          birthDate,
          gender,
        })),
      },
    }
  );

  return (data.children ?? []).map(toChild);
}

/** Бүх хэрэглэгчийг жагсаана (зөвхөн админ уншиж чадна). */
export async function listUsers(): Promise<AppUser[]> {
  const data = await apiFetch<{ users: UserRow[] }>("/api/users");
  return data.users.map(toAppUser);
}

/** Хэрэглэгчийн эрхийг солино (зөвхөн админ). */
export async function setUserRole(uid: string, role: UserRole) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: { role } });
}

/** Хэрэглэгчийн төлөвийг солино — зөвшөөрөх / блоклох (зөвхөн админ). */
export async function setUserStatus(uid: string, status: UserStatus) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: { status } });
}

/**
 * Хэрэглэгчийг бүрмөсөн устгана — профайл ба нэвтрэх бүртгэл (зөвхөн админ).
 * Буцаах боломжгүй.
 */
export async function deleteUser(uid: string) {
  await apiFetch(`/api/users/${uid}`, { method: "DELETE" });
}

/** Админ бус хэрэглэгчид мэдэгдэл илгээх эрх олгох/хасах (зөвхөн админ). */
export async function setUserCanNotify(uid: string, canNotify: boolean) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: { canNotify } });
}

/** Эд хөрөнгийн Кодчилол удирдах эрхийг олгох / хаах (админ). */
export async function setUserCanCode(uid: string, canCode: boolean) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: { canCode } });
}

/** Үгийн үйлчлэлд нийтлэл оруулах эрхийг олгох / хаах (админ). */
export async function setUserCanWordPost(uid: string, canWordPost: boolean) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: { canWordPost } });
}

/**
 * Чуулганы харьяалал — аймгууд ба дуудлагууд (зөвхөн админ).
 * Хэрэглэгч өөрөө эдгээрийг засах боломжгүй.
 */
export async function setUserChurchInfo(
  uid: string,
  patch: { aimags?: string[]; callings?: string[] }
) {
  await apiFetch(`/api/users/${uid}`, { method: "PATCH", body: patch });
}

export { roleLabels, roleDescriptions, statusLabels } from "./permissions";
