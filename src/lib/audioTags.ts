"use client";

/**
 * MP3 файлын дотор хадгалагдсан нэр, нүүр зургийг (ID3) уншина — аудио
 * оруулахад талбаруудыг урьдчилж бөглөхөд. Уншиж чадахгүй бол хоосон буцаана;
 * хэрэглэгч гараар бичиж, зураг сонгоно.
 */
export async function readAudioTags(file: File): Promise<{ title?: string; cover?: File }> {
  try {
    const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      const tags = await input.getMetadataTags();
      const title = tags.title?.trim() || undefined;
      const image =
        tags.images?.find((item) => item.kind === "coverFront") ?? tags.images?.[0];
      const cover =
        image && image.mimeType.startsWith("image/")
          ? new File([new Uint8Array(image.data)], `cover.${image.mimeType.split("/")[1] || "jpg"}`, {
              type: image.mimeType,
            })
          : undefined;
      return { title, cover };
    } finally {
      input.dispose();
    }
  } catch (error) {
    console.warn("MP3-ийн нэр, зургийг уншиж чадсангүй:", error);
    return {};
  }
}
