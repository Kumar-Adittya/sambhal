/**
 * Property (listing) media wiring for the listings API. Server only.
 * listings.images (first = cover) and listings.video_url stay the source the website reads;
 * media_assets holds keys, metadata, order and role for every stored file, plus floor plans
 * and documents, which have no listing columns.
 */
import { sql } from "@/lib/db";
import { MEDIA_PUBLIC_PATH, assetIdFromUrl } from "@/lib/media-rules";
import { listTenantFiles, syncEntityMedia, deleteEntityMedia, toClientAsset, type TenantRef } from "./media-service";

const asUrls = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean) : null;

/**
 * Link uploaded files to the saved listing and drop any URL that points at another tenant's file.
 * Only roles present in the request body are synced (PATCH keeps the rest).
 * Returns sanitized values for the listing columns that were sent.
 */
export async function syncListingMedia(
  tenant: TenantRef,
  listingId: string,
  body: Record<string, unknown>,
): Promise<{ images?: string[]; video_url?: string | null }> {
  const out: { images?: string[]; video_url?: string | null } = {};
  const images = asUrls(body.images);
  if (images) {
    const items = images.map((url, i) => ({ url, role: i === 0 ? "cover" : "gallery" }));
    const { allowedUrls } = await syncEntityMedia({
      tenant,
      module: "properties",
      entityType: "listing",
      entityId: listingId,
      roles: ["cover", "gallery"],
      items,
    });
    out.images = images.filter((u) => !isStored(u) || allowedUrls.has(u));
  }
  if (body.video_url !== undefined) {
    const v = String(body.video_url ?? "").trim();
    const { allowedUrls } = await syncEntityMedia({
      tenant,
      module: "properties",
      entityType: "listing",
      entityId: listingId,
      roles: ["video"],
      items: v ? [{ url: v, role: "video" }] : [],
    });
    out.video_url = v && (!isStored(v) || allowedUrls.has(v)) ? v : v ? null : "";
  }
  for (const [field, role] of [
    ["floor_plans", "floor_plan"],
    ["documents", "document"],
  ] as const) {
    const list = asUrls(body[field]);
    if (!list) continue;
    await syncEntityMedia({
      tenant,
      module: "properties",
      entityType: "listing",
      entityId: listingId,
      roles: [role],
      // Documents may be sent as /api/media/<id>/download links or bare asset URLs.
      items: list.map((u) => ({ url: normalizeAssetRef(u), role })),
    });
  }
  return out;
}

function isStored(url: string) {
  return Boolean(assetIdFromUrl(url));
}

function normalizeAssetRef(u: string) {
  const m = /^\/api\/media\/([0-9a-f-]{36})\//i.exec(u) || /^([0-9a-f-]{36})$/i.exec(u);
  return m ? `${MEDIA_PUBLIC_PATH}${m[1]}/file` : u;
}

/** Floor plans and documents of a listing, in order, for the edit form and the website. */
export async function listingAttachments(tenantId: string, listingId: string) {
  const rows = await listTenantFiles(tenantId, { module: "properties", entityType: "listing", entityId: listingId });
  return {
    floor_plans: rows.filter((r) => r.role === "floor_plan").map(toClientAsset),
    documents: rows.filter((r) => r.role === "document").map(toClientAsset),
  };
}

export async function deleteListingMedia(tenantId: string, listingId: string) {
  return deleteEntityMedia(tenantId, "properties", "listing", listingId);
}

/** Update listing columns after a sync removed foreign/unknown stored URLs. */
export async function applySanitizedListingMedia(
  tenantId: string,
  listingId: string,
  original: Record<string, unknown>,
  clean: { images?: string[]; video_url?: string | null },
) {
  const imgChanged = clean.images && JSON.stringify(clean.images) !== JSON.stringify(asUrls(original.images));
  const vidChanged = clean.video_url !== undefined && clean.video_url !== String(original.video_url ?? "").trim();
  if (!imgChanged && !vidChanged) return false;
  await sql(
    `update listings set images = coalesce($3, images), video_url = case when $4::boolean then $5 else video_url end
      where account_id=$1 and id=$2`,
    [tenantId, listingId, imgChanged ? clean.images : null, vidChanged, clean.video_url || null],
  );
  return true;
}
