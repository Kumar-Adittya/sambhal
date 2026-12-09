import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

/**
 * Upload one property photo or video in a single request (kept for older clients).
 * Goes through the central media service: stored under
 * sambhaal/tenants/<slug>/properties/<listing-id | _unassigned>/<gallery|videos>/…
 * and returns a public /media/a/<id>/<name> URL for listings.images / listings.video_url.
 * New uploads use /api/media/uploads (progress, direct-to-bucket, floor plans, documents).
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "The upload was cut off. Try a smaller file." }, { status: 400 });
  }
  const kind = form.get("kind") === "video" ? "video" : "photo";
  const listingId = form.get("listing_id") ? String(form.get("listing_id")) : null;
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  }
  try {
    const svc = await import("@/lib/storage/media-service");
    await svc.assertEntityBelongsToTenant(account.id, "properties", listingId);
    const asset = await svc.uploadFile({
      tenant: { id: account.id, slug: account.slug },
      target: {
        module: "properties",
        role: kind === "video" ? "video" : "gallery",
        entityType: listingId ? "listing" : null,
        entityId: listingId || svc.PENDING_ENTITY,
      },
      fileName: file.name || kind,
      body: Buffer.from(await file.arrayBuffer()),
      uploadedBy: user.id,
    });
    const out = svc.toClientAsset(asset);
    return NextResponse.json(
      { ok: true, kind, url: out.url, id: out.id, name: file.name, size: out.size, type: out.mime_type },
      { status: 201 },
    );
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
