import { NextResponse } from "next/server";
import { getTenantObject, resolveStorageDriver } from "@/lib/storage/object-store";
import { LISTING_MEDIA_PURPOSE, mimeFromName } from "@/lib/listing-media";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public read for uploaded property photos/videos (they appear on the dealer's
 * website). Only keys under <account>/listing-media/ are served; every other
 * stored file (inbox attachments, invoices…) stays private.
 */
export async function GET(request: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await ctx.params;
  const segments = (parts || []).map((p) => decodeURIComponent(p));
  if (
    segments.length < 3 ||
    !UUID.test(segments[0]) ||
    segments[1] !== LISTING_MEDIA_PURPOSE ||
    segments.some((s) => !s || s === "." || s === ".." || s.includes("/") || s.includes("\\"))
  ) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const key = segments.join("/");
  const mime = mimeFromName(key);
  if (!mime) return NextResponse.json({ error: "not_found" }, { status: 404 });

  let body: Buffer;
  try {
    body = await getTenantObject({ accountId: segments[0], key, driver: resolveStorageDriver() });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };

  // Byte ranges let Safari and iOS play and seek videos.
  const range = request.headers.get("range");
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (m && (m[1] || m[2])) {
    const size = body.byteLength;
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    }
    const chunk = body.subarray(start, end + 1);
    return new NextResponse(new Uint8Array(chunk), {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(chunk.byteLength),
      },
    });
  }

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: { ...headers, "Content-Length": String(body.byteLength) },
  });
}
