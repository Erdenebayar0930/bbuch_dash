/**
 * next-pwa-ийн үүсгэсэн service worker-т нэмэгддэг өөрийн код.
 *
 * ЗОРИУЛАЛТ: банкны аппаас «Хуваалцах» дарж дансны хуулгыг шууд энэ апп руу
 * илгээх (Web Share Target).
 *
 * Яагаад service worker хэрэгтэй вэ: share target нь файлыг POST-оор
 * ЗАМ РУУ (/statement) илгээдэг, харин Next.js-ийн хуудас POST хүлээж авдаггүй.
 * Тиймээс SW нь тэр POST-ыг барьж аваад, файлыг Cache Storage-д түр хийж,
 * хуудсыг GET-ээр нээнэ. Хуудас нь ачаалахдаа файлыг кэшээс авна.
 *
 * Файл сервер рүү ЭНД илгээгдэхгүй — хэрэглэгч хуудсан дээр баталгаажуулсны
 * дараа л, нэвтэрсэн сессээрээ илгээнэ.
 *
 * ⚠ Доорх хоёр тогтмол нь `src/lib/shareTarget.ts`-тэй ЯГ ТААРАХ ёстой.
 * Service worker тусдаа bundle тул тэндээс import хийж чадахгүй.
 */
const SHARE_CACHE = "shared-statement";
const SHARE_KEY = "/__shared-statement";

/** Share target аль зам руу POST хийхийг manifest.json дээр заасан */
const SHARE_PATH = "/statement";

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "POST") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== SHARE_PATH) {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const form = await request.formData();
        const file = form.get("file");

        if (file && typeof file !== "string") {
          const cache = await caches.open(SHARE_CACHE);

          // Нэрийг толгойд хадгална — Response нь файлын нэрийг үлдээдэггүй
          await cache.put(
            SHARE_KEY,
            new Response(file, {
              headers: {
                "content-type": file.type || "application/octet-stream",
                "x-share-filename": encodeURIComponent(
                  file.name || "statement.xlsx"
                ),
              },
            })
          );
        }
      } catch (error) {
        // Файлыг барьж чадаагүй ч хуудсыг нээнэ — хэрэглэгч гараар сонгож болно
        console.error("Хуваалцсан файлыг хадгалж чадсангүй:", error);
      }

      // 303 — POST-ыг GET болгон хөрвүүлнэ, эс бөгөөс дахин POST давтагдана
      return Response.redirect(`${SHARE_PATH}?shared=1`, 303);
    })()
  );
});

/* -------------------------------------------------------------------------- */
/* MP3 ба бичлэгийг нэг л удаа татах                                           */
/* -------------------------------------------------------------------------- */

/**
 * Тоглуулагч файлыг хэсэг хэсгээр (`Range`) хүсдэг бөгөөд хэсэгчилсэн (206)
 * хариуг HTTP кэш найдвартай хадгалдаггүй — дахин сонсох, гүйлгэх бүрт файл
 * серверээс дахин татагддаг байв.
 *
 * Иймд файлыг тогтмол хэмжээтэй блокуудаар (`MEDIA_BLOCK`) Cache Storage-д
 * хадгална. Тоглуулагч аль ч хэсгийг хүссэн бай, тэр хэсгийн блокуудыг кэшээс
 * авч, байхгүйг нь л серверээс татна — нэг хэсэг хоёр удаа татагдахгүй.
 * Тоглуулагч уншихын хэрээр л (pull) блок татна: `preload="metadata"` нь
 * зөвхөн эхний блокийг авч, бүтэн файлыг татахгүй.
 *
 * Зөвхөн агуулга нь хэзээ ч өөрчлөгддөггүй файлууд: MP3 ба хөрвүүлсэн бичлэг
 * (`-720.mp4`, `-360.mp4`). Эх бичлэгийн хаягийн ард хөрвүүлсний дараа өөр
 * файл ирдэг тул (@see app/uploads/[...path]/route.ts) кэшлэхгүй.
 */
const MEDIA_CACHE = "media-blocks-v1";
/** Өмнөх хувилбарын (бүтэн файл хадгалдаг) кэш — устгана */
const OLD_MEDIA_CACHES = ["media-files-v1"];
const MEDIA_BLOCK = 256 * 1024;
/** Хамгийн олон хадгалах блок (~200MB) — хуучнаас нь эхэлж устгана */
const MEDIA_MAX_BLOCKS = 800;
const MEDIA_PATH = /^\/uploads\/posts\/.+(?:\.mp3|-(?:720|360)\.mp4)$/i;

/** Татагдаж буй блокууд — нэг блокийг зэрэг хоёр удаа татахгүй */
const blockDownloads = new Map();
let putsSinceTrim = 0;

self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all(OLD_MEDIA_CACHES.map((name) => caches.delete(name))).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !MEDIA_PATH.test(url.pathname)) return;

  event.respondWith(serveMedia(request, url.pathname));
  // next-pwa-ийн ерөнхий дүрэм (CacheFirst + 206) дахин хариулах гэж оролдохгүй
  event.stopImmediatePropagation();
});

async function serveMedia(request, path) {
  const range = parseRange(request.headers.get("range"));
  if (!range) return fetch(request);

  let cache;
  let first;
  try {
    cache = await caches.open(MEDIA_CACHE);
    // Төгсгөлөөс тоолсон хүсэлтэд (`bytes=-500`) эхлээд нийт хэмжээ хэрэгтэй
    const size = range.start === null ? (await getBlock(cache, path, 0)).size : null;
    const start = range.start ?? Math.max(0, size - range.end);
    first = { start, block: await getBlock(cache, path, Math.floor(start / MEDIA_BLOCK)) };
  } catch {
    return fetch(request);
  }

  const { size, type } = first.block;
  const start = first.start;
  const end = range.start !== null && range.end !== null ? Math.min(range.end, size - 1) : size - 1;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }

  const firstIndex = Math.floor(start / MEDIA_BLOCK);
  const lastIndex = Math.floor(end / MEDIA_BLOCK);
  let index = firstIndex;

  const body = new ReadableStream(
    {
      async pull(controller) {
        try {
          const block = index === firstIndex ? first.block : await getBlock(cache, path, index);
          // Тоглуулагч цааш уншиж байна (жинхэнэ тоглуулалт) — дараагийн блокийг урьдчилан
          if (index > firstIndex && index < lastIndex) getBlock(cache, path, index + 1).catch(() => {});

          const blockStart = index * MEDIA_BLOCK;
          const from = Math.max(start, blockStart) - blockStart;
          const to = Math.min(end, blockStart + block.data.byteLength - 1) - blockStart + 1;
          controller.enqueue(block.data.subarray(from, to));
          index += 1;
          if (index > lastIndex) controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    },
    // Тоглуулагч уншаагүй байхад урьдчилан татахгүй
    { highWaterMark: 0 },
  );

  return new Response(body, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": type,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    },
  });
}

/** Блок — кэшээс, байхгүй бол серверээс татаж кэшлэнэ: `{ data, size, type }` */
function getBlock(cache, path, index) {
  const key = `${path}?media-block=${index}`;
  let pending = blockDownloads.get(key);
  if (!pending) {
    pending = loadBlock(cache, path, index, key).finally(() => blockDownloads.delete(key));
    blockDownloads.set(key, pending);
  }
  return pending;
}

async function loadBlock(cache, path, index, key) {
  const cached = await cache.match(key);
  if (cached) {
    return {
      data: new Uint8Array(await cached.arrayBuffer()),
      size: Number(cached.headers.get("X-Total-Size")),
      type: cached.headers.get("Content-Type") || "application/octet-stream",
    };
  }

  const from = index * MEDIA_BLOCK;
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { Range: `bytes=${from}-${from + MEDIA_BLOCK - 1}` },
  });
  const total = /\/(\d+)$/.exec(response.headers.get("content-range") || "");
  if (response.status !== 206 || !total) throw new Error(`Блок татагдсангүй: ${response.status}`);

  const data = new Uint8Array(await response.arrayBuffer());
  const size = Number(total[1]);
  const type = response.headers.get("Content-Type") || "application/octet-stream";

  cache
    .put(key, new Response(data, { headers: { "Content-Type": type, "X-Total-Size": String(size) } }))
    .then(() => {
      putsSinceTrim += 1;
      if (putsSinceTrim >= 50) {
        putsSinceTrim = 0;
        return trimMediaCache(cache);
      }
    })
    .catch((error) => console.warn("Блокийг кэшлэж чадсангүй:", error));

  return { data, size, type };
}

function parseRange(header) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!match || (!match[1] && !match[2])) return null;
  return {
    start: match[1] ? Number(match[1]) : null,
    end: match[2] ? Number(match[2]) : null,
  };
}

/** Хамгийн хуучин блокуудыг хасаж, хязгаарт багтаана */
async function trimMediaCache(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MEDIA_MAX_BLOCKS; i++) await cache.delete(keys[i]);
}
