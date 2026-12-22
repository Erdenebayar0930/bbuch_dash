import { useEffect } from "react";

/**
 * Хуудсан дээр нэг л аудио/бичлэг тоглоно — шинээр тоглуулахад өмнө нь
 * тоглож байсан бусад `<audio>`/`<video>`-г зогсооно.
 *
 * `play` үзэгдэл дээш дамжихгүй тул `document` дээр capture-аар сонсоно —
 * дэлгэрэнгүй цонх (portal) доторх тоглуулагч ч хамрагдана.
 */
export function useSinglePlayback() {
  useEffect(() => {
    const onPlay = (event: Event) => {
      const current = event.target;
      if (!(current instanceof HTMLMediaElement)) return;
      document.querySelectorAll<HTMLMediaElement>("audio, video").forEach((media) => {
        if (media !== current && !media.paused) media.pause();
      });
    };
    document.addEventListener("play", onPlay, true);
    return () => document.removeEventListener("play", onPlay, true);
  }, []);
}
