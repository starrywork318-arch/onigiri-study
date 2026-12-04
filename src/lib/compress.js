// Browser-only image compression for uploads (scanned notes/papers that are
// too large). Recompresses to a max dimension and JPEG quality. Non-images and
// already-small images pass through unchanged.
export async function compressImage(file, maxDim = 1600, quality = 0.72) {
  if (!file || !file.type || !file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.(png|jpeg|jpg|webp)$/i, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}