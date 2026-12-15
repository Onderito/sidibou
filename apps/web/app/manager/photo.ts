// Ne conserve pas les métadonnées EXIF ni le nom d'origine du fichier.
export async function preparePhoto(file: File) {
  if (
    file.size > 20 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)
  )
    throw Error();
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const canvas = document.createElement("canvas");
    for (const size of [1800, 1500, 1200, 960]) {
      const ratio = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.82),
      );
      if (blob && blob.size <= 524288)
        return new File([blob], "facture.jpg", { type: "image/jpeg" });
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}
