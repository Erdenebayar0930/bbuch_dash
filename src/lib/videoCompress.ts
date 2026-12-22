"use client";

/**
 * Бичлэгийг ХЭРЭГЛЭГЧИЙН КОМПЬЮТЕР ДЭЭР шахна — байршуулахаас өмнө.
 *
 * Хөтчийн WebCodecs (компьютерын видео карт) ашигладаг тул хурдан, сервер
 * ачаалахгүй, WASM татахгүй. Үр дүн нь H.264 + AAC MP4 — бүх төхөөрөмж
 * тоглуулна. Сервер дээрх дараагийн хөрвүүлэлт (@see lib/api/videoTranscode.ts)
 * хэвээр ажиллана; энэ нь зөвхөн байршуулах хэмжээг багасгана.
 *
 * `mediabunny`-г хэрэгтэй үед нь л ачаална — бусад хуудасны багцад орохгүй.
 */

export type VideoQuality = "original" | "1080" | "720" | "480" | "360";

export const VIDEO_QUALITIES: {
  key: VideoQuality;
  label: string;
  /** Богино талын дээд хэмжээ (px) */
  height?: number;
  /** Видеоны bitrate (бит/сек) */
  bitrate?: number;
}[] = [
  { key: "original", label: "Эх хувилбар (шахахгүй)" },
  { key: "1080", label: "1080p — өндөр", height: 1080, bitrate: 4_000_000 },
  { key: "720", label: "720p — дунд", height: 720, bitrate: 2_000_000 },
  { key: "480", label: "480p — бага", height: 480, bitrate: 1_000_000 },
  { key: "360", label: "360p — хамгийн бага", height: 360, bitrate: 600_000 },
];

export const DEFAULT_VIDEO_QUALITY: VideoQuality = "720";

/** Дууны bitrate — яриа, магтаалд хангалттай */
const AUDIO_BITRATE = 128_000;

/** Энэ хөтөч бичлэг шахаж чадах эсэх (Chrome, Edge, Safari 16.4+) */
export const canCompressVideo = () =>
  typeof window !== "undefined" && "VideoEncoder" in window && "AudioEncoder" in window;

/** H.264 тэгш хэмжээ шаарддаг */
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

export type CompressJob = {
  /** Дуусахад шахсан файл; шахах шаардлагагүй бол эх файл өөрөө */
  result: Promise<File>;
  cancel: () => void;
};

/**
 * Шахалтыг эхлүүлнэ. Үр дүн эхээсээ том болвол эх файлыг буцаана —
 * аль хэдийн жижиг бичлэгийг томруулахгүй.
 */
export function compressVideo(
  file: File,
  quality: VideoQuality,
  onProgress?: (fraction: number) => void
): CompressJob {
  const preset = VIDEO_QUALITIES.find((item) => item.key === quality);
  let cancelled = false;
  let cancelConversion: (() => Promise<void>) | null = null;

  const result = (async () => {
    if (!preset?.height || !preset.bitrate) return file;
    if (!canCompressVideo()) {
      throw new Error("Энэ хөтөч бичлэг шахаж чадахгүй. Chrome эсвэл Edge ашиглана уу.");
    }

    const {
      ALL_FORMATS,
      BlobSource,
      BufferTarget,
      Conversion,
      Input,
      Mp4OutputFormat,
      Output,
      Quality,
      canEncodeAudio,
      canEncodeVideo,
    } = await import("mediabunny");

    const [avc, aac] = await Promise.all([canEncodeVideo("avc"), canEncodeAudio("aac")]);
    if (!avc || !aac) {
      throw new Error("Энэ компьютер H.264/AAC шахалт дэмждэггүй. Эх хувилбараар оруулна уу.");
    }

    const target = preset.height;
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    });

    try {
      const conversion = await Conversion.init({
        input,
        output,
        tracks: "primary",
        video: (track) => {
          const width = track.displayWidth;
          const height = track.displayHeight;
          const scale = Math.min(1, target / Math.min(width, height));
          return {
            codec: "avc",
            quality: new Quality({ bitrate: preset.bitrate }),
            forceTranscode: true,
            // Босоо (утасны) бичлэг ч зөв — богино талаар нь хэмжинэ
            ...(scale < 1 ? { width: even(width * scale), height: even(height * scale), fit: "fill" as const } : {}),
          };
        },
        audio: { codec: "aac", quality: new Quality({ bitrate: AUDIO_BITRATE }) },
      });

      if (!conversion.isValid) {
        throw new Error("Энэ бичлэгийн форматыг шахаж чадсангүй. Эх хувилбараар оруулна уу.");
      }
      // Дуу хаягдаж, дуугүй бичлэг гарахаас сэргийлнэ
      if (conversion.discardedTracks.some((item) => item.track.isAudioTrack() && item.reason !== "discarded_by_user")) {
        throw new Error("Бичлэгийн дууг шахаж чадсангүй. Эх хувилбараар оруулна уу.");
      }

      cancelConversion = () => conversion.cancel();
      if (cancelled) await conversion.cancel();

      conversion.onProgress = (progress) => onProgress?.(progress);
      await conversion.execute();

      const buffer = (output.target as InstanceType<typeof BufferTarget>).buffer;
      if (!buffer) throw new Error("Шахалт дуусаагүй.");
      if (buffer.byteLength >= file.size) return file;

      const name = file.name.replace(/\.[^.]+$/, "") + ".mp4";
      return new File([buffer], name, { type: "video/mp4", lastModified: Date.now() });
    } finally {
      input.dispose();
    }
  })();

  return {
    result,
    cancel: () => {
      cancelled = true;
      void cancelConversion?.();
    },
  };
}
