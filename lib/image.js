// Resizes and converts a photo to WebP in the browser. Falls back to the original file.
export async function shrink(file, max = 1200, quality = 0.85) {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return (await new Promise((r) => c.toBlob(r, 'image/webp', quality))) || file;
  } catch {
    return file;
  }
}
