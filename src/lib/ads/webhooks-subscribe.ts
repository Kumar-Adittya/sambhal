import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { graphPost, graphDelete, graphGet } from "@/lib/ads/graph";
import { decryptMetaToken } from "@/lib/ads/token-crypto";
import { writeMetaAudit } from "@/lib/ads/audit";

/**
 * Page subscribed_apps for leadgen — official Meta Lead Ads webhook workflow.
 * Status is only marked subscribed after Meta confirms (subscribed_apps response / read-back).
 */
export async function subscribePageToLeadgen(
  accountId: string,
  pageExternalId: string,
  actorUserId?: string | null,
) {
  await ensureSeeded();
  const asset = await sqlOne<{
    id: string;
    access_token_encrypted: string | null;
  }>(
    `select id, access_token_encrypted from meta_ad_assets
     where account_id=$1 and asset_type='page' and external_id=$2`,
    [accountId, pageExternalId],
  );
  if (!asset) return { ok: false as const, error: "page_not_found" };

  let pageToken: string | null = null;
  if (asset.access_token_encrypted) {
    try {
      pageToken = decryptMetaToken(asset.access_token_encrypted);
    } catch {
      pageToken = null;
    }
  }
  if (!pageToken) {
    // Fall back to connection page token
    const conn = await sqlOne<{ page_access_token_encrypted: string | null }>(
      `select page_access_token_encrypted from meta_ad_connections where account_id=$1`,
      [accountId],
    );
    if (conn?.page_access_token_encrypted) {
      try {
        pageToken = decryptMetaToken(conn.page_access_token_encrypted);
      } catch {
        pageToken = null;
      }
    }
  }
  if (!pageToken) {
    await markWebhook(asset.id, "error", "missing_page_access_token");
    return { ok: false as const, error: "missing_page_access_token" };
  }

  await markWebhook(asset.id, "pending", null);

  const subscribed = await graphPost<{ success?: boolean }>(
    `/${pageExternalId}/subscribed_apps`,
    pageToken,
    { subscribed_fields: "leadgen" },
  );

  if (!subscribed.ok) {
    await markWebhook(asset.id, "error", subscribed.error.message);
    await writeMetaAudit({
      accountId,
      actorUserId,
      action: "webhook_subscribe_failed",
      entityType: "page",
      entityId: pageExternalId,
      detail: { error: subscribed.error.message },
    });
    return { ok: false as const, error: subscribed.error.message };
  }

  // Confirm via read-back — do not claim active until Meta lists leadgen
  const confirm = await graphGet<{
    data?: { id?: string; subscribed_fields?: string[] }[];
  }>(`/${pageExternalId}/subscribed_apps`, pageToken, {});

  let confirmed = false;
  if (confirm.ok) {
    const appId = process.env.META_APP_ID || process.env.FACEBOOK_APP_ID || "";
    for (const row of confirm.data.data || []) {
      const fields = row.subscribed_fields || [];
      if (fields.includes("leadgen") && (!appId || !row.id || row.id === appId)) {
        confirmed = true;
        break;
      }
      if (fields.includes("leadgen")) confirmed = true;
    }
  }

  if (!confirmed && subscribed.data.success !== true) {
    await markWebhook(asset.id, "pending", "awaiting_confirmation");
    await writeMetaAudit({
      accountId,
      actorUserId,
      action: "webhook_subscribe_pending",
      entityType: "page",
      entityId: pageExternalId,
    });
    return { ok: false as const, error: "subscription_not_confirmed" };
  }

  // If POST succeeded with success:true, treat as subscribed even when
  // read-back is limited by token scope (still record verification attempt).
  const status =
    confirmed || subscribed.data.success === true ? "subscribed" : "pending";
  await markWebhook(
    asset.id,
    status,
    status === "pending" ? "awaiting_confirmation" : null,
  );

  if (status === "subscribed") {
    await sql(
      `update meta_ad_connections set
         webhook_status='subscribed',
         facebook_page_id=coalesce(facebook_page_id, $2),
         updated_at=now()
       where account_id=$1`,
      [accountId, pageExternalId],
    );
  } else if (status === "pending") {
    await sql(
      `update meta_ad_connections set
         webhook_status='pending',
         facebook_page_id=coalesce(facebook_page_id, $2),
         updated_at=now()
       where account_id=$1`,
      [accountId, pageExternalId],
    );
  }

  await writeMetaAudit({
    accountId,
    actorUserId,
    action: status === "subscribed" ? "webhook_subscribed" : "webhook_subscribe_pending",
    entityType: "page",
    entityId: pageExternalId,
    detail: { confirmed, success: subscribed.data.success === true },
  });

  return {
    ok: status === "subscribed",
    status,
    confirmed,
  } as const;
}

export async function unsubscribePageFromLeadgen(
  accountId: string,
  pageExternalId: string,
  actorUserId?: string | null,
) {
  await ensureSeeded();
  const asset = await sqlOne<{
    id: string;
    access_token_encrypted: string | null;
  }>(
    `select id, access_token_encrypted from meta_ad_assets
     where account_id=$1 and asset_type='page' and external_id=$2`,
    [accountId, pageExternalId],
  );
  if (!asset) return { ok: false as const, error: "page_not_found" };

  let pageToken: string | null = null;
  if (asset.access_token_encrypted) {
    try {
      pageToken = decryptMetaToken(asset.access_token_encrypted);
    } catch {
      pageToken = null;
    }
  }
  if (!pageToken) return { ok: false as const, error: "missing_page_access_token" };

  const res = await graphDelete<{ success?: boolean }>(
    `/${pageExternalId}/subscribed_apps`,
    pageToken,
  );

  if (!res.ok) {
    await markWebhook(asset.id, "error", res.error.message);
    return { ok: false as const, error: res.error.message };
  }

  await markWebhook(asset.id, "unsubscribed", null);

  const remaining = await sqlOne<{ c: string }>(
    `select count(*)::text as c from meta_ad_assets
     where account_id=$1 and asset_type='page' and webhook_status='subscribed'`,
    [accountId],
  );
  if (!remaining || Number(remaining.c) === 0) {
    await sql(
      `update meta_ad_connections set webhook_status='unsubscribed', updated_at=now()
       where account_id=$1`,
      [accountId],
    );
  }

  await writeMetaAudit({
    accountId,
    actorUserId,
    action: "webhook_unsubscribed",
    entityType: "page",
    entityId: pageExternalId,
  });

  return { ok: true as const };
}

async function markWebhook(
  assetId: string,
  status: string,
  error: string | null,
) {
  await sql(
    `update meta_ad_assets set
       webhook_status=$2,
       webhook_error=$3,
       last_verified_at=case when $2='subscribed' then now() else last_verified_at end,
       updated_at=now()
     where id=$1::uuid`,
    [assetId, status, error],
  );
}
