"use client";

/** Composer photo cap. Server image limit stays a little higher so a compressed file still fits. */
export const POST_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

export const POST_PHOTO_ACCEPT =
  "image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

const MAX_EDGE = 1600;

function isHeic(file: File): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return type === "image/heic" || type === "image/heif" || name.endsWith(".heic") || name.endsWith(".heif");
}

function isAllowedPhoto(file: File): boolean {
  if (isHeic(file)) return true;
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    type === "image/jpeg" ||
    type === "image/jpg" ||
    type === "image/png" ||
    type === "image/webp" ||
    /\.(jpe?g|png|webp)$/.test(name)
  );
}

/** Shrink a raster photo in the browser. HEIC is left as-is when the browser cannot draw it. */
async function compressRaster(file: File): Promise<File> {
  if (isHeic(file) || file.type === "image/gif") return file;
  if (typeof createImageBitmap !== "function") return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), "image/jpeg", 0.82);
  });
  if (!blob || blob.size >= file.size) return file;
  const base = file.name.replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
}

export async function prepareComposerPhoto(
  file: File,
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (!isAllowedPhoto(file)) {
    return { ok: false, error: "Use a JPG, PNG, WebP, or HEIC photo." };
  }
  if (file.size > POST_PHOTO_MAX_BYTES) {
    return { ok: false, error: "Photo must be under 10 MB." };
  }
  const compressed = await compressRaster(file);
  if (compressed.size > POST_PHOTO_MAX_BYTES) {
    return { ok: false, error: "Photo must be under 10 MB." };
  }
  return { ok: true, file: compressed };
}
