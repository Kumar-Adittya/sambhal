/**
 * Microsite media wiring (account-level microsite = entity "main"). Server only.
 * microsite_settings keeps holding the URLs the templates read (logo_url, favicon_url,
 * banner_images); this links uploaded files to the microsite, files them under
 * tenants/<slug>/microsites/main/<branding/logo | branding/favicon | banners>/, removes
 * files that were replaced, and strips URLs that point at another tenant's files.
 */
import { sql } from "@/lib/db";
import { assetIdFromUrl } from "@/lib/media-rules";
import { syncEntityMedia, type TenantRef } from "./media-service";

export const MAIN_MICROSITE_ID = "main";

export async function syncMicrositeMedia(tenant: TenantRef, body: Record<string, unknown>) {
  const base = {
    tenant,
    module: "microsites" as const,
    entityType: "microsite",
    entityId: MAIN_MICROSITE_ID,
  };
  const updates: Record<string, unknown> = {};

  const single = async (field: "logo_url" | "favicon_url", role: string, clear?: boolean) => {
    if (body[field] === undefined && !clear) return;
    const url = clear ? "" : String(body[field] ?? "").trim();
    const { allowedUrls } = await syncEntityMedia({ ...base, roles: [role], items: url ? [{ url, role }] : [] });
    if (url && assetIdFromUrl(url) && !allowedUrls.has(url)) updates[field] = null;
  };
  await single("logo_url", "logo", Boolean(body.clear_logo));
  await single("favicon_url", "favicon");

  if (Array.isArray(body.banner_images)) {
    const urls = body.banner_images.map((u) => String(u ?? "").trim()).filter(Boolean);
    const { allowedUrls } = await syncEntityMedia({
      ...base,
      roles: ["banner"],
      items: urls.map((url) => ({ url, role: "banner" })),
    });
    const clean = urls.filter((u) => !assetIdFromUrl(u) || allowedUrls.has(u));
    if (clean.length !== urls.length) updates.banner_images = clean;
  }

  if ("logo_url" in updates) await sql(`update microsite_settings set logo_url=null where account_id=$1`, [tenant.id]);
  if ("favicon_url" in updates)
    await sql(`update microsite_settings set favicon_url=null where account_id=$1`, [tenant.id]);
  if (updates.banner_images)
    await sql(`update microsite_settings set banner_images=$2 where account_id=$1`, [tenant.id, updates.banner_images]);
}
