/** Нүүр хуудасны нийтлэлийн хязгаарууд — сервер ба клиент хоёул эндээс уншина. */

/** Нэг нийтлэлд хавсаргах файлын (зураг + видео + баримт) дээд тоо */
export const MAX_POST_MEDIA = 10;

/** Нийтлэлийн бичвэрийн дээд урт */
export const MAX_POST_LENGTH = 10_000;

/** Нэг зургийн дээд хэмжээ — storage.rules-тэй ижил байлгана */
export const MAX_POST_IMAGE_BYTES = 10 * 1024 * 1024;

/** Нэг видео файлын дээд хэмжээ — storage.rules-тэй ижил байлгана */
export const MAX_POST_VIDEO_BYTES = 200 * 1024 * 1024;

/** Хавсралт баримтын (PDF, Word, Excel, PowerPoint) дээд хэмжээ */
export const MAX_POST_FILE_BYTES = 25 * 1024 * 1024;

/** Хавсаргаж болох баримтын төрлүүд — сервер (lib/api/fileStore.ts) ч мөн шалгана */
export const POST_FILE_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];

/** `<input accept>` — зарим утас MIME-ээр биш өргөтгөлөөр шүүдэг */
export const POST_FILE_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx," + POST_FILE_TYPES.join(",");

/** Хавсралтын нэрийн дээд урт */
export const MAX_POST_FILE_NAME = 200;

/** Нэг аудио (MP3) файлын дээд хэмжээ — сервер (lib/api/fileStore.ts) ч мөн шалгана */
export const MAX_POST_AUDIO_BYTES = 200 * 1024 * 1024;

/** Аудио — зөвхөн MP3. Зарим хөтөч `audio/mp3` гэж өгдөг. */
export const POST_AUDIO_TYPES = ["audio/mpeg", "audio/mp3"];

export const POST_AUDIO_ACCEPT = ".mp3,audio/mpeg";

/**
 * Нийтлэлийн нэг файлын хадгалсан бүх зам — аудиогийн нүүр зураг (`cover`)
 * тусдаа файл тул устгах, засварт үлдээхэд хамт тооцно.
 */
export const mediaPaths = (item: { path: string; cover?: { path: string } | null }): string[] =>
  item.cover?.path ? [item.path, item.cover.path] : [item.path];

/** 1536000 → «1.5 MB» */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Видео холбоосын дээд урт — баазын varchar(500)-тэй ижил */
export const MAX_POST_LINK_LENGTH = 500;

export type VideoEmbed = { provider: "youtube" | "facebook"; embedUrl: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * YouTube/Facebook видеоны холбоосыг iframe-д тавих хаяг болгоно. Танихгүй
 * холбоос бол null — сервер ч мөн үүгээр шалгаж, өөр сайтыг суулгахгүй.
 */
export function parseVideoLink(value: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.replace(/^(www\.|m\.)/, "");

  if (host === "youtube.com" || host === "youtu.be" || host === "music.youtube.com") {
    let id = "";
    if (host === "youtu.be") {
      id = url.pathname.slice(1).split("/")[0];
    } else if (url.pathname === "/watch") {
      id = url.searchParams.get("v") ?? "";
    } else {
      const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/);
      id = match?.[1] ?? "";
    }
    return YOUTUBE_ID.test(id)
      ? { provider: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}` }
      : null;
  }

  if (host === "facebook.com" || host === "fb.watch") {
    url.protocol = "https:";
    return {
      provider: "facebook",
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        url.toString()
      )}&show_text=false`,
    };
  }

  return null;
}

/** Нийтлэлийн огноо — `YYYY-MM-DD` (өмнөх хувилбарын `YYYY-MM` ч хүчинтэй) */
export const POST_PERIOD = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/;

/** Он сар сонгох доод хязгаар */
export const POST_PERIOD_MIN_YEAR = 2000;

/** Улаанбаатарын цагийн бүс (UTC+8, зуны цаг байхгүй) */
const UB_OFFSET_MS = 8 * 3_600_000;

/** Огнооны түлхүүр `YYYY-MM-DD` — Улаанбаатарын цагаар */
export const postDateKey = (date: Date) => new Date(date.getTime() + UB_OFFSET_MS).toISOString().slice(0, 10);

/** Өнөөдөр (Улаанбаатар) — нийтлэлийн огнооны анхдагч утга */
export const todayKey = () => postDateKey(new Date());

/** `2025-03-14` эсвэл (зөвхөн он сар бол) `2025-03` — огнооны нэг формат (@see lib/dateFormat.ts) */
export function formatPostPeriod(period: string): string {
  return POST_PERIOD.test(period) ? period : "";
}

/**
 * Нийтлэлийн самбар — нүүр хуудас эсвэл Санхүүгийн «…талаар» табууд. Бүгд
 * нэг `posts` хүснэгтэд, `board` баганаар ялгагдана; зөвшөөрөл нь адилхан.
 */
export const POST_BOARDS = {
  home: { url: "/", label: "Нүүр" },
  // Үгийн үйлчлэл (@see app/(dashboard)/word-ministry): «Үгийн цаг» — он сартай
  // бичлэг; «Гарын авлагын лайв» — аймаг бүрийн гарын авлага, нийтлэл бүр нэг
  // хичээл (олон бичлэг + эх Word/PDF). `aimag` — зөвхөн тэр аймгийн гишүүд
  // харж, Word-ыг засна (@see RESTRICTED_BOARDS, boardAimag).
  "word-hour": { url: "/word-ministry", label: "Үгийн цаг" },
  "handbook-guard": { url: "/word-ministry", label: "Гарын авлага: Харуулын аймаг", aimag: "guard" },
  "handbook-praise": { url: "/word-ministry", label: "Гарын авлага: Магтаалын аймаг", aimag: "praise" },
  "handbook-supply": { url: "/word-ministry", label: "Гарын авлага: Хангамжийн аймаг", aimag: "supply" },
  "handbook-commission": {
    url: "/word-ministry",
    label: "Гарын авлага: Агуу захирамжийн аймаг",
    aimag: "commission",
  },
  "handbook-service": { url: "/word-ministry", label: "Гарын авлага: Туслах үйлчлэх аймаг", aimag: "service" },
  tithe: { url: "/finance/allocation", label: "1/10 ба өргөлийн талаар" },
  land: { url: "/finance/land-tithe", label: "Газрын 1/10-ийн талаар" },
  "tithe-giving": { url: "/finance/allocation", label: "1/10 ба өргөл: Өргөж буй байдал" },
  "land-giving": { url: "/finance/land-tithe", label: "Газрын 1/10: Өргөж буй байдал" },
  "guard-map-revealed": { url: "/aimag/guard/map", label: "Илчлэгдсэн үйлчлэл" },
  "guard-map-done": { url: "/aimag/guard/map", label: "Гүйцэтгэсэн үйлчлэл" },
  "guard-duty": { url: "/aimag/guard/duty", label: "Харуулын үүрэгт зогсох" },
  "praise-hall": { url: "/aimag/praise/hall", label: "Асрын үйлчлэлийн талаар" },
  "praise-hall-orders": { url: "/aimag/praise/hall", label: "Асарт үйлчлэх тушаал ба онцлогууд" },
  // АЗ-ийн үйлчлэлийн табууд (@see app/(dashboard)/aimag/commission/az)
  "az-research": { url: "/aimag/commission/az", label: "АЗ: Олон улсын судалгаа" },
  "az-life": { url: "/aimag/commission/az", label: "АЗ: Амийн үйлчлэл" },
  "az-intercession": { url: "/aimag/commission/az", label: "АЗ: Зуучлан залбирал" },
  "az-gospel": { url: "/aimag/commission/az", label: "АЗ: Сайнмэдээ тараалт" },
  "az-team-gospel": { url: "/aimag/commission/az", label: "АЗ: Багийн ЗБ сайнмэдээ" },
  // ААХ-ийн үйлчлэлийн дэд цэсүүд
  // ААХ: Судалгааны 7 сэдэв — нэг хуудасны табууд
  "aah-r-livestock": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Мал аж ахуй" },
  "aah-r-farming": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Газар тариалан" },
  "aah-r-ecology": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Экологи" },
  "aah-r-water": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Усан хангамж" },
  "aah-r-materials": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Түүхий эд" },
  "aah-r-plastic": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Хуванцар" },
  "aah-r-legal": { url: "/aimag/commission/aah/research", label: "ААХ судалгаа: Эрх зүй" },
  "aah-revelation": { url: "/aimag/commission/aah/revelation", label: "ААХ-ийн илчлэл" },
  "aah-commands": { url: "/aimag/commission/aah/commands", label: "ААХ-ийн тушаал" },
  "service-services": { url: "/aimag/service/services", label: "Туслах үйлчлэлүүд" },
  "service-projects": { url: "/aimag/service/projects", label: "Төслүүд" },
  "service-media": { url: "/aimag/service/media", label: "Медиа" },
  // Д.У.Т-ийн дэд цэсүүд. `dut` нь хуучин самбар — одоо «Илчлэл».
  dut: { url: "/dut/revelation", label: "Д.У.Т: Илчлэл" },
  "dut-commands": { url: "/dut/commands", label: "Д.У.Т: Тушаал" },
  "dut-research": { url: "/dut/research", label: "Д.У.Т: Судалгаа" },
  "dut-battles": { url: "/dut/battles", label: "Д.У.Т: Хийгдсэн тулаан" },
  "supply-kingdom": { url: "/aimag/supply/kingdom", label: "Хаанчлалын хангамж" },
  donation: { url: "/finance/donations", label: "Хандивын талаар" },
  alms: { url: "/finance/alms", label: "Өглөгийн талаар" },
  supply: { url: "/finance/supply", label: "Хангамжийн талаар" },
} as const;

export type PostBoard = keyof typeof POST_BOARDS;

/**
 * Эрх олгосон хүнд л нээгдэх самбар → шаардах аймгийн түлхүүр
 * (profileOptions.aimags). API нь `requireAimag`-аар шалгана; админ бүгдийг.
 */
export const RESTRICTED_BOARDS: Partial<Record<PostBoard, string>> = {
  dut: "dut",
  "dut-commands": "dut",
  "dut-research": "dut",
  "dut-battles": "dut",
  "handbook-guard": "guard",
  "handbook-praise": "praise",
  "handbook-supply": "supply",
  "handbook-commission": "commission",
  "handbook-service": "service",
};

/** Аймгуудын гарын авлагын самбар — Үгийн үйлчлэл → Гарын авлагын лайв табын дэд табууд */
export const HANDBOOK_BOARDS = [
  "handbook-guard",
  "handbook-praise",
  "handbook-supply",
  "handbook-commission",
  "handbook-service",
] as const satisfies readonly PostBoard[];

/**
 * Нийтлэл бүрийг «Зөвхөн аймагт» эсвэл «Бүх хүнд» (`posts.is_public`)
 * харуулж болох самбар — аймгуудын гарын авлага. Аймгийн бус хүн «Бүх хүнд»
 * нийтлэлийг л харна. Бусад хязгаартай самбар (Д.У.Т) зөвхөн гишүүдэд.
 */
export const PUBLIC_OPTION_BOARDS: ReadonlySet<PostBoard> = new Set<PostBoard>(HANDBOOK_BOARDS);

/**
 * Самбар аль аймгийнх вэ (profileOptions.aimags түлхүүр) — хуудасны замаас:
 * `/aimag/<түлхүүр>/…`, `/dut…`, `/tahilt…`. Нүүр, Санхүүгийн самбар аймаггүй (null).
 */
export function boardAimag(board: PostBoard): string | null {
  const entry = POST_BOARDS[board];
  // Замаас үл хамааран аймаг нь шууд заагдсан самбар (аймгуудын гарын авлага)
  if ("aimag" in entry) return entry.aimag;
  const url = entry.url;
  const match = /^\/aimag\/([a-z]+)/.exec(url);
  if (match) return match[1];
  if (url.startsWith("/dut")) return "dut";
  if (url.startsWith("/tahilt")) return "tahilt";
  return null;
}

/**
 * Зөвшөөрөлгүй самбар — эрхтэй гишүүний бичсэн нийтлэл шууд нийтлэгдэнэ
 * (зөвшөөрөгчид мэдэгдэл очихгүй).
 */
export const NO_REVIEW_BOARDS: ReadonlySet<PostBoard> = new Set<PostBoard>([
  "dut-research",
  "dut-battles",
]);

/**
 * Нэр цохож болдог самбар — нийтлэл бүрт гишүүдийн (эсвэл системд бүртгэлгүй
 * хүний) нэрийг жагсааж тэмдэглэнэ. Бусад самбарт нэрийн талбар гарахгүй.
 */
export const TAGGABLE_BOARDS: ReadonlySet<PostBoard> = new Set<PostBoard>(["praise-hall-orders"]);

/**
 * Бичлэгийг байршуулахаас өмнө хэрэглэгчийн компьютер дээр чанар сонгож
 * шахдаг самбар (@see lib/videoCompress.ts) — урт бичлэг оруулдаг хэсгүүд.
 */
export const VIDEO_COMPRESS_BOARDS: ReadonlySet<PostBoard> = new Set<PostBoard>([
  "word-hour",
  ...HANDBOOK_BOARDS,
]);

/**
 * Үгийн үйлчлэлийн самбарууд — зөвхөн админ эсвэл админаас «Үгийн үйлчлэлд
 * нийтлэх эрх» (`canWordPost`) авсан хүн нийтлэл оруулна; бусад нь зөвхөн үзнэ.
 * Нийтлэл бичих хэсэг нь «Мэдээлэл оруулах» товчны ард нуугдана.
 */
export const WORD_BOARDS: ReadonlySet<PostBoard> = VIDEO_COMPRESS_BOARDS;

/** Цохсон нэр — `uid` нь системийн гишүүн бол, гараар бичсэн нэр бол null */
export type PostTag = { uid: string | null; name: string };

/** Нэг нийтлэлд цохох нэрийн дээд тоо */
export const MAX_POST_TAGS = 60;

/** Нэг нэрийн дээд урт */
export const MAX_POST_TAG_NAME = 80;

export const isPostBoard =(value: unknown): value is PostBoard =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(POST_BOARDS, value);
