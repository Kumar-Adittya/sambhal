import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { bytesResponse } from "@/lib/storage/serve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public delivery for approved public media only (property photos, floor plans, videos,
 * microsite branding). The bucket stays private and private files always 404 here.
 * - Images are streamed with immutable caching, because next/image's optimizer can't follow
 *   redirects for local paths (and a CDN can cache them).
 * - Videos and PDFs on S3 get a 302 to a short-lived presigned URL: no app egress, and the
 *   bucket serves byte ranges for video seeking.
 *   OBJECT_STORAGE_PUBLIC_DELIVERY=redirect sends images that way too.
 * ?v=thumb serves the 480px WebP preview when one exists.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await ensureSeeded();
  const svc = await import("@/lib/storage/media-service");
  const asset = await svc.getPublicAsset(id);
  if (!asset) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const thumb = new URL(request.url).searchParams.get("v") === "thumb" && Boolean(asset.thumbnail_key);

  const isImage = thumb || asset.mime_type.startsWith("image/");
  const redirectAll = process.env.OBJECT_STORAGE_PUBLIC_DELIVERY?.trim() === "redirect";
  if (asset.storage_driver === "s3" && (!isImage || redirectAll)) {
    try {
      const signed = await svc.signAsset(asset, {
        inline: true,
        thumb,
        expiresInSeconds: svc.PUBLIC_URL_TTL_SECONDS,
      });
      const res = NextResponse.redirect(signed.url, 302);
      // Cache the redirect for less than the signature lifetime.
      res.headers.set("Cache-Control", `public, max-age=${svc.PUBLIC_URL_TTL_SECONDS - 600}`);
      return res;
    } catch {
      return NextResponse.json({ error: "storage_unavailable" }, { status: 503 });
    }
  }

  let body: Buffer;
  try {
    body = await svc.readAssetBytes(asset, thumb);
  } catch (error) {
    const unavailable = (error as { name?: string })?.name === "StorageUnavailableError";
    return NextResponse.json({ error: unavailable ? "storage_unavailable" : "not_found" }, { status: unavailable ? 503 : 404 });
  }
  return bytesResponse(request, body, {
    "Content-Type": thumb ? "image/webp" : asset.mime_type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Disposition": "inline",
  });
}
