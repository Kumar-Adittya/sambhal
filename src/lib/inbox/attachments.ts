/** Allowed inbox compose attachments: PDF + common image formats. */
export const INBOX_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

export const INBOX_ATTACHMENT_ACCEPT =
  "image/jpeg,image/jpg,image/png,image/gif,image/webp,image/bmp,image/heic,image/heif,application/pdf,.pdf,.jpg,.jpeg,.png,.gif,.webp,.bmp,.heic,.heif";

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/bmp",
  "image/heic",
  "image/heif",
]);

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
};

export function normalizeAttachmentMime(mime: string | null | undefined, fileName?: string) {
  const raw = (mime || "").trim().toLowerCase();
  if (raw && ALLOWED_MIME.has(raw)) {
    return raw === "image/jpg" ? "image/jpeg" : raw;
  }
  const ext = (fileName || "").split(".").pop()?.toLowerCase() || "";
  return EXT_TO_MIME[ext] || null;
}

export function isAllowedInboxAttachment(mime: string | null | undefined, fileName?: string) {
  return Boolean(normalizeAttachmentMime(mime, fileName));
}

export function isImageAttachmentType(type: string | null | undefined) {
  const t = (type || "").toLowerCase();
  return t.startsWith("image/") || t === "image";
}

export function isPdfAttachmentType(type: string | null | undefined) {
  const t = (type || "").toLowerCase();
  return t === "application/pdf" || t === "pdf" || t === "document";
}

export function attachmentFileNameFromUrl(url: string | null | undefined, fallback = "attachment") {
  if (!url) return fallback;
  if (url.startsWith("data:")) {
    const match = /^data:([^;]+)/i.exec(url);
    const mime = match?.[1]?.toLowerCase() || "";
    if (mime === "application/pdf") return `${fallback}.pdf`;
    if (mime.startsWith("image/")) {
      const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "img";
      return `${fallback}.${ext}`;
    }
    return fallback;
  }
  try {
    const path = new URL(url, "http://local").pathname;
    const name = path.split("/").pop();
    if (name && name.includes(".")) return decodeURIComponent(name);
  } catch {
    // ignore
  }
  return fallback;
}
