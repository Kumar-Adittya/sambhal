/**
 * Property photo / video upload rules, shared by the upload API and the form.
 * Pure constants and helpers only (safe to import in client components).
 *
 * Sizes stay under the 10 MB request body that Next.js buffers when
 * middleware is present (proxyClientMaxBodySize default), so a single
 * upload request is never cut short.
 */
export const LISTING_PHOTO_MAX_BYTES = 8 * 1024 * 1024;
export const LISTING_VIDEO_MAX_BYTES = 9 * 1024 * 1024;
export const LISTING_MAX_PHOTOS = 20;

export const LISTING_PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const LISTING_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export const LISTING_PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
export const LISTING_VIDEO_ACCEPT = ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime";

/** Public path prefix that serves uploaded listing media (no login needed: shown on the website). */
export const LISTING_MEDIA_PATH = "/media/listings/";
export const LISTING_MEDIA_PURPOSE = "listing-media";

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

export function mimeFromName(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return EXT_MIME[ext] ?? null;
}

export function formatMb(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
