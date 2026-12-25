/** The largest profile picture shown is 72 px: 320 px on the short side stays sharp on every screen. */
export const PROFILE_PHOTO_SIDE = 320;

/** The size to draw a picture at: never enlarged, same proportions. */
export function profilePhotoSize(width: number, height: number, side = PROFILE_PHOTO_SIDE) {
  const scale = Math.min(1, side / Math.min(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * A smaller copy of the chosen picture, so that it is not downloaded at full size on every visit.
 * The original is kept when the browser cannot draw it or when the copy is not lighter.
 */
export async function shrinkProfilePhoto(dataUrl: string): Promise<string> {
  try {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const size = profilePhotoSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return dataUrl;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, size.width, size.height);
    // WebP keeps transparency; a browser that cannot write it answers with a PNG.
    const smaller = canvas.toDataURL("image/webp", 0.88);
    return /^data:image\/(?:png|webp);base64,/.test(smaller) && smaller.length < dataUrl.length ? smaller : dataUrl;
  } catch {
    return dataUrl;
  }
}
