import { listStoredAssets } from "@/lib/ads/discover";
import { getMetaConnection } from "@/lib/ads/meta";

/**
 * Distinguishes organic Instagram connection vs advertising identity.
 * An organic IG link does not automatically grant advertising capability.
 */
export async function evaluateInstagramAdvertisingEligibility(
  accountId: string,
  instagramId?: string | null,
) {
  const conn = await getMetaConnection(accountId);
  const assets = await listStoredAssets(accountId);
  const igAssets = assets.filter((a) => a.asset_type === "instagram");
  const pages = assets.filter((a) => a.asset_type === "page" && a.selected);

  const targetId = instagramId || conn?.instagram_account_id || null;
  const ig = targetId
    ? igAssets.find((a) => a.external_id === targetId) || null
    : igAssets.find((a) => a.selected) || igAssets[0] || null;

  const associatedPageId = ig?.parent_external_id || null;
  const pageSelected = associatedPageId
    ? pages.some((p) => p.external_id === associatedPageId) ||
      conn?.facebook_page_id === associatedPageId
    : Boolean(conn?.facebook_page_id);

  const organicConnected = Boolean(conn?.instagram_account_id || ig);
  const eligibleForAds =
    Boolean(ig || conn?.instagram_account_id) &&
    Boolean(associatedPageId || conn?.facebook_page_id) &&
    pageSelected &&
    conn?.mode === "live" &&
    Boolean(conn.has_credentials);

  return {
    organic_connected: organicConnected,
    advertising_identity: ig
      ? {
          id: ig.external_id,
          name: ig.name,
          associated_page_id: associatedPageId,
        }
      : conn?.instagram_account_id
        ? {
            id: conn.instagram_account_id,
            name: conn.instagram_account_name,
            associated_page_id: conn.facebook_page_id,
          }
        : null,
    page_association_ok: Boolean(associatedPageId || conn?.facebook_page_id),
    eligible_for_ads: eligibleForAds,
    notes: [
      organicConnected
        ? "Instagram professional account is linked."
        : "No Instagram professional account discovered.",
      eligibleForAds
        ? "Eligible to use as Instagram advertising identity in Meta Marketing API creatives (Page-associated)."
        : "Not eligible for Instagram advertising yet — requires live Meta OAuth, Page association, and selected assets. Organic connection alone is insufficient.",
      "Instagram placements are configured per ad set; they are separate from organic posting.",
    ],
  };
}
