import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { graphGet } from "@/lib/ads/graph";
import { encryptMetaToken } from "@/lib/ads/token-crypto";
import { getDecryptedUserToken } from "@/lib/ads/oauth";
import { writeMetaAudit } from "@/lib/ads/audit";

export type DiscoveredAsset = {
  asset_type: "business" | "page" | "ad_account" | "instagram" | "lead_form";
  external_id: string;
  name: string | null;
  parent_external_id?: string | null;
  metadata?: Record<string, unknown>;
  access_token?: string | null;
};

export async function discoverMetaAssets(accountId: string) {
  const auth = await getDecryptedUserToken(accountId);
  if (!auth?.token) {
    return { ok: false as const, error: "not_connected_or_demo" };
  }

  const assets: DiscoveredAsset[] = [];
  const errors: string[] = [];

  // Business portfolios (requires business_management)
  const businesses = await graphGet<{
    data?: { id: string; name?: string }[];
  }>("/me/businesses", auth.token, { fields: "id,name" });
  if (businesses.ok) {
    for (const b of businesses.data.data || []) {
      assets.push({
        asset_type: "business",
        external_id: b.id,
        name: b.name || null,
      });
    }
  } else {
    errors.push(`businesses:${businesses.error.message}`);
  }

  // Facebook Pages (pages_show_list) — includes page access tokens
  const pages = await graphGet<{
    data?: {
      id: string;
      name?: string;
      access_token?: string;
      tasks?: string[];
      instagram_business_account?: { id: string };
    }[];
  }>("/me/accounts", auth.token, {
    fields: "id,name,access_token,tasks,instagram_business_account",
  });
  if (pages.ok) {
    for (const p of pages.data.data || []) {
      assets.push({
        asset_type: "page",
        external_id: p.id,
        name: p.name || null,
        access_token: p.access_token || null,
        metadata: { tasks: p.tasks || [] },
      });
      if (p.instagram_business_account?.id) {
        const igId = p.instagram_business_account.id;
        const ig = await graphGet<{ id?: string; username?: string }>(
          `/${igId}`,
          p.access_token || auth.token,
          { fields: "id,username" },
        );
        assets.push({
          asset_type: "instagram",
          external_id: igId,
          name: ig.ok ? ig.data.username || igId : igId,
          parent_external_id: p.id,
          metadata: {
            note: "Instagram professional account linked to Page; not all ad workflows apply.",
          },
        });
      }
    }
  } else {
    errors.push(`pages:${pages.error.message}`);
  }

  // Ad accounts
  const ads = await graphGet<{
    data?: { id: string; account_id?: string; name?: string; account_status?: number }[];
  }>("/me/adaccounts", auth.token, { fields: "id,account_id,name,account_status" });
  if (ads.ok) {
    for (const a of ads.data.data || []) {
      assets.push({
        asset_type: "ad_account",
        external_id: a.id,
        name: a.name || a.account_id || a.id,
        metadata: { account_status: a.account_status },
      });
    }
  } else {
    errors.push(`adaccounts:${ads.error.message}`);
  }

  // Lead forms per discovered page (does not invent forms)
  for (const page of assets.filter((a) => a.asset_type === "page")) {
    const token = page.access_token || auth.token;
    const forms = await graphGet<{
      data?: { id: string; name?: string; status?: string; locale?: string }[];
    }>(`/${page.external_id}/leadgen_forms`, token, {
      fields: "id,name,status,locale",
    });
    if (forms.ok) {
      for (const f of forms.data.data || []) {
        assets.push({
          asset_type: "lead_form",
          external_id: f.id,
          name: f.name || f.id,
          parent_external_id: page.external_id,
          metadata: { status: f.status, locale: f.locale },
        });
      }
    }
  }

  await persistDiscoveredAssets(accountId, assets);
  await sql(
    `update meta_ad_connections set last_synced_at=now(), updated_at=now() where account_id=$1`,
    [accountId],
  );
  await writeMetaAudit({
    accountId,
    action: "assets_discovered",
    detail: {
      counts: {
        business: assets.filter((a) => a.asset_type === "business").length,
        page: assets.filter((a) => a.asset_type === "page").length,
        ad_account: assets.filter((a) => a.asset_type === "ad_account").length,
        instagram: assets.filter((a) => a.asset_type === "instagram").length,
        lead_form: assets.filter((a) => a.asset_type === "lead_form").length,
      },
      errors,
    },
  });

  return {
    ok: true as const,
    assets: assets.map((a) => {
      const { access_token: _omit, ...rest } = a;
      void _omit;
      return rest;
    }),
    errors,
  };
}

async function persistDiscoveredAssets(accountId: string, assets: DiscoveredAsset[]) {
  await ensureSeeded();
  const conn = await sqlOne<{ id: string }>(
    `select id from meta_ad_connections where account_id=$1`,
    [accountId],
  );
  if (!conn) return;

  for (const a of assets) {
    const enc = a.access_token ? encryptMetaToken(a.access_token) : null;
    await sql(
      `insert into meta_ad_assets (
         account_id, connection_id, asset_type, external_id, name, parent_external_id,
         metadata, access_token_encrypted, updated_at
       ) values (
         $1::uuid,$2::uuid,$3,$4,$5,$6,$7::jsonb,$8,now()
       )
       on conflict (account_id, asset_type, external_id) do update set
         name=excluded.name,
         parent_external_id=excluded.parent_external_id,
         metadata=excluded.metadata,
         access_token_encrypted=coalesce(excluded.access_token_encrypted, meta_ad_assets.access_token_encrypted),
         updated_at=now()`,
      [
        accountId,
        conn.id,
        a.asset_type,
        a.external_id,
        a.name,
        a.parent_external_id || null,
        JSON.stringify(a.metadata || {}),
        enc,
      ],
    );
  }
}

export async function listStoredAssets(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    asset_type: string;
    external_id: string;
    name: string | null;
    parent_external_id: string | null;
    metadata: Record<string, unknown>;
    selected: boolean;
    webhook_status: string;
    webhook_error: string | null;
    last_verified_at: string | null;
    has_page_token: boolean;
  }>(
    `select id, asset_type, external_id, name, parent_external_id, metadata, selected,
            webhook_status, webhook_error, last_verified_at,
            (access_token_encrypted is not null) as has_page_token
     from meta_ad_assets
     where account_id=$1
     order by asset_type, name nulls last`,
    [accountId],
  );
}

export async function selectMetaAssets(
  accountId: string,
  input: {
    pageIds?: string[];
    adAccountIds?: string[];
    instagramIds?: string[];
    actorUserId?: string | null;
  },
) {
  await ensureSeeded();
  const pageIds = input.pageIds || [];
  const adAccountIds = input.adAccountIds || [];
  const instagramIds = input.instagramIds || [];

  await sql(
    `update meta_ad_assets set selected=false, updated_at=now()
     where account_id=$1 and asset_type in ('page','ad_account','instagram')`,
    [accountId],
  );

  for (const id of pageIds) {
    await sql(
      `update meta_ad_assets set selected=true, updated_at=now()
       where account_id=$1 and asset_type='page' and external_id=$2`,
      [accountId, id],
    );
  }
  for (const id of adAccountIds) {
    await sql(
      `update meta_ad_assets set selected=true, updated_at=now()
       where account_id=$1 and asset_type='ad_account' and external_id=$2`,
      [accountId, id],
    );
  }
  for (const id of instagramIds) {
    await sql(
      `update meta_ad_assets set selected=true, updated_at=now()
       where account_id=$1 and asset_type='instagram' and external_id=$2`,
      [accountId, id],
    );
  }

  // Mirror primary page onto connection row for existing webhook resolver
  const primaryPage = await sqlOne<{
    external_id: string;
    name: string | null;
    access_token_encrypted: string | null;
  }>(
    `select external_id, name, access_token_encrypted from meta_ad_assets
     where account_id=$1 and asset_type='page' and selected=true
     order by updated_at desc limit 1`,
    [accountId],
  );
  const primaryAd = await sqlOne<{ external_id: string }>(
    `select external_id from meta_ad_assets
     where account_id=$1 and asset_type='ad_account' and selected=true
     order by updated_at desc limit 1`,
    [accountId],
  );
  const primaryIg = await sqlOne<{ external_id: string; name: string | null }>(
    `select external_id, name from meta_ad_assets
     where account_id=$1 and asset_type='instagram' and selected=true
     order by updated_at desc limit 1`,
    [accountId],
  );

  await sql(
    `update meta_ad_connections set
       facebook_page_id=$2,
       facebook_page_name=$3,
       meta_ad_account_id=coalesce($4, meta_ad_account_id),
       instagram_account_id=$5,
       instagram_account_name=$6,
       page_access_token_encrypted=coalesce($7, page_access_token_encrypted),
       updated_at=now()
     where account_id=$1`,
    [
      accountId,
      primaryPage?.external_id || null,
      primaryPage?.name || null,
      primaryAd?.external_id || null,
      primaryIg?.external_id || null,
      primaryIg?.name || null,
      primaryPage?.access_token_encrypted || null,
    ],
  );

  await writeMetaAudit({
    accountId,
    actorUserId: input.actorUserId,
    action: "assets_selected",
    detail: {
      pages: pageIds,
      ad_accounts: adAccountIds,
      instagram: instagramIds,
    },
  });

  return { ok: true as const, primaryPageId: primaryPage?.external_id || null };
}
