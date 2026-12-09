import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  LISTING_MEDIA_PATH,
  LISTING_MEDIA_PURPOSE,
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  LISTING_VIDEO_MAX_BYTES,
  LISTING_VIDEO_TYPES,
  formatMb,
} from "@/lib/listing-media";

export const runtime = "nodejs";

/** Check the file's first bytes so a renamed HTML/SVG file can't be stored as a photo. */
function sniff(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "video/webm";
  if (buf.toString("ascii", 4, 8) === "ftyp") {
    const brand = buf.toString("ascii", 8, 12);
    return brand.startsWith("qt") ? "video/quicktime" : "video/mp4";
  }
  return null;
}

/**
 * Upload one property photo or video. Stores it with the shared object storage
 * (local disk or S3, per OBJECT_STORAGE_DRIVER) under the dealer's account and
 * returns a public URL to put in listings.images / listings.video_url.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account } = ctx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;

  const { putTenantObject, resolveStorageDriver } = await import("@/lib/storage/object-store");
  const driver = resolveStorageDriver();
  if (driver === "db_legacy") {
    return NextResponse.json(
      { error: "File uploads aren't set up on this server yet. Paste a photo link instead." },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "The upload was cut off. Try a smaller file." }, { status: 400 });
  }
  const kind = form.get("kind") === "video" ? "video" : "photo";
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  }

  const allowed = kind === "video" ? LISTING_VIDEO_TYPES : LISTING_PHOTO_TYPES;
  const max = kind === "video" ? LISTING_VIDEO_MAX_BYTES : LISTING_PHOTO_MAX_BYTES;
  if (file.size > max) {
    return NextResponse.json(
      { error: `${kind === "video" ? "Video" : "Photo"} must be under ${formatMb(max)}.` },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  // Trust the file's bytes, not its name or the browser's guess.
  const actual = sniff(buffer);
  if (!actual || !(actual in allowed)) {
    return NextResponse.json(
      {
        error:
          kind === "video"
            ? "Use an MP4, WebM or MOV video."
            : "Use a JPG, PNG or WebP photo. iPhone HEIC photos need to be saved as JPG first.",
      },
      { status: 400 },
    );
  }

  const base = (file.name || kind).replace(/\.[^.]+$/, "").slice(0, 60) || kind;
  const stored = await putTenantObject({
    accountId: account.id,
    purpose: LISTING_MEDIA_PURPOSE,
    fileName: `${base}.${allowed[actual]}`,
    contentType: actual,
    body: buffer,
    driver,
  });

  return NextResponse.json(
    {
      ok: true,
      kind,
      url: `${LISTING_MEDIA_PATH}${stored.key.split("/").map(encodeURIComponent).join("/")}`,
      name: file.name,
      size: stored.byteSize,
      type: actual,
    },
    { status: 201 },
  );
}
