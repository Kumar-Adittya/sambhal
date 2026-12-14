/**
 * Upload rules shared by the media API and upload components.
 * Pure constants and helpers only (safe to import in client components).
 */

export type MediaModule =
  | "properties"
  | "microsites"
  | "agents"
  | "company"
  | "users"
  | "campaigns"
  | "whatsapp"
  | "general";

export type MediaKind = "image" | "logo" | "video" | "document" | "icon";

export const MEDIA_TYPES: Record<MediaKind, Record<string, string>> = {
  image: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
  // Microsite site logo: PNG or JPEG/JPG only (no WebP).
  logo: { "image/jpeg": "jpg", "image/png": "png" },
  // Favicons: PNG or ICO. SVG is never accepted anywhere (it can carry script).
  icon: { "image/png": "png", "image/x-icon": "ico", "image/vnd.microsoft.icon": "ico" },
  video: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" },
  document: {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  },
};

export const MEDIA_ACCEPT: Record<MediaKind, string> = {
  image: ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp",
  logo: ".png,.jpg,.jpeg,image/png,image/jpeg",
  icon: ".png,.ico,image/png,image/x-icon",
  video: ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime",
  document: ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp",
};

/**
 * Sizes when the file goes through the app server. Next.js buffers at most 10 MB of
 * request body when middleware runs, so every server-path upload stays under that.
 */
export const MEDIA_MAX_BYTES: Record<MediaKind, number> = {
  image: 8 * 1024 * 1024,
  logo: 8 * 1024 * 1024,
  icon: 1 * 1024 * 1024,
  video: 9 * 1024 * 1024,
  document: 9 * 1024 * 1024,
};

/** Sizes when the browser uploads straight to the bucket with a presigned URL (OBJECT_STORAGE_DIRECT_UPLOAD=1). */
export const MEDIA_MAX_BYTES_DIRECT: Record<MediaKind, number> = {
  image: 15 * 1024 * 1024,
  logo: 15 * 1024 * 1024,
  icon: 1 * 1024 * 1024,
  video: 200 * 1024 * 1024,
  document: 50 * 1024 * 1024,
};

/**
 * Where each role lives, what it accepts, and whether it is shown publicly.
 * Roles not listed are rejected by the API.
 */
export const MEDIA_ROLES: Record<
  MediaModule,
  Record<string, { kind: MediaKind; folder: string; visibility: "public" | "private" }>
> = {
  properties: {
    cover: { kind: "image", folder: "cover", visibility: "public" },
    gallery: { kind: "image", folder: "gallery", visibility: "public" },
    floor_plan: { kind: "document", folder: "floor-plans", visibility: "public" },
    document: { kind: "document", folder: "documents", visibility: "private" },
    video: { kind: "video", folder: "videos", visibility: "public" },
  },
  microsites: {
    logo: { kind: "logo", folder: "branding/logo", visibility: "public" },
    favicon: { kind: "icon", folder: "branding/favicon", visibility: "public" },
    banner: { kind: "image", folder: "banners", visibility: "public" },
    banner_mobile: { kind: "image", folder: "banners/mobile", visibility: "public" },
    gallery: { kind: "image", folder: "gallery", visibility: "public" },
    project: { kind: "image", folder: "projects", visibility: "public" },
    about: { kind: "image", folder: "gallery/about", visibility: "public" },
    amenity: { kind: "image", folder: "amenities", visibility: "public" },
    testimonial: { kind: "image", folder: "testimonials", visibility: "public" },
    section: { kind: "image", folder: "gallery/sections", visibility: "public" },
  },
  agents: {
    profile: { kind: "image", folder: "profile", visibility: "public" },
    document: { kind: "document", folder: "documents", visibility: "private" },
  },
  company: {
    logo: { kind: "image", folder: "logos", visibility: "public" },
    branding: { kind: "image", folder: "branding", visibility: "public" },
    document: { kind: "document", folder: "documents", visibility: "private" },
  },
  users: {
    profile: { kind: "image", folder: "profile", visibility: "public" },
  },
  campaigns: {
    image: { kind: "image", folder: "images", visibility: "public" },
    attachment: { kind: "document", folder: "attachments", visibility: "private" },
  },
  whatsapp: {
    brochure: { kind: "document", folder: "brochures", visibility: "private" },
    attachment: { kind: "document", folder: "attachments", visibility: "private" },
  },
  general: {
    image: { kind: "image", folder: "images", visibility: "public" },
    document: { kind: "document", folder: "documents", visibility: "private" },
  },
};

/** Modules whose files sit under a per-entity folder ({module}/{entity-id}/...). */
export const MODULES_WITH_ENTITY: ReadonlySet<MediaModule> = new Set([
  "properties",
  "microsites",
  "agents",
  "users",
  "campaigns",
  "whatsapp",
]);

/** Public URL prefix for stored media. Format: /media/a/<asset-id>/<file-name> */
export const MEDIA_PUBLIC_PATH = "/media/a/";

export function mediaRole(module: string, role: string) {
  const m = MEDIA_ROLES[module as MediaModule];
  return m ? m[role] ?? null : null;
}

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  ico: "image/x-icon",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  pdf: "application/pdf",
};

export function mimeFromFileName(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return EXT_MIME[ext] ?? null;
}

/** Asset id from a stored-media URL (/media/a/<id>/...), or null for any other URL. */
export function assetIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^(?:https?:\/\/[^/]+)?\/media\/a\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$|\?)/i.exec(
    url.trim(),
  );
  return m ? m[1].toLowerCase() : null;
}

export function thumbnailUrl(url: string): string {
  return assetIdFromUrl(url) ? `${url.split("?")[0]}?v=thumb` : url;
}

export function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
