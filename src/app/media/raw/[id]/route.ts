import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { bytesResponse } from "@/lib/storage/serve";
import type { MediaAsset } from "@/lib/storage/media-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local-driver equivalent of a presigned S3 URL: bytes for one asset, authorized only by
 * an HMAC signature with expiry (issued after the tenant check in /api/media/:id/download).
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const variant = url.searchParams.get("v") === "thumb" ? "thumb" : "file";
  const disp = url.searchParams.get("d") === "inline" ? "inline" : "attachment";
  const exp = Number(url.searchParams.get("exp") || 0);
  const sig = url.searchParams.get("sig") || "";
  const svc = await import("@/lib/storage/media-service");
  if (!svc.verifyLocalSignature(id, exp, variant, disp, sig)) {
    return NextResponse.json({ error: "invalid_or_expired_signature" }, { status: 403 });
  }
  await ensureSeeded();
  const asset = await sqlOne<MediaAsset>(`select * from media_assets where id=$1 and status='ready'`, [id]);
  if (!asset || asset.storage_driver !== "local") return NextResponse.json({ error: "not_found" }, { status: 404 });
  let body: Buffer;
  try {
    body = await svc.readAssetBytes(asset, variant === "thumb");
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const name = (asset.original_filename || "file").replace(/["\\\r\n]/g, "");
  return bytesResponse(request, body, {
    "Content-Type": variant === "thumb" ? "image/webp" : asset.mime_type,
    "Cache-Control": "private, max-age=60",
    "Content-Disposition": `${disp}; filename="${name}"`,
  });
}
