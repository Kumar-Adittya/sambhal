import { waGraphVersion } from "@/lib/whatsapp/graph-version";
import { randomBytes } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { findWaAssetOwnedElsewhere, saveWaCloudConfig } from "@/lib/whatsapp/cloud-api";
import { getPlatformMetaRuntimeConfig } from "@/lib/whatsapp/platform-meta";

/**
 * Meta WhatsApp Embedded Signup helpers (Phase 3 security).
 * After code exchange, WABA/phone must be Graph-verified against the exchanged token.
 * Tokens are stored via existing saveWaCloudConfig encryption and never returned.
 */



export async function embeddedSignupConfigured() {
  const cfg = await getPlatformMetaRuntimeConfig();
  return Boolean(
    cfg.meta_app_id && cfg.meta_app_secret && cfg.embedded_signup_config_id,
  );
}

export async function createWhatsAppOAuthState(input: {
  accountId: string;
  userId?: string | null;
}) {
  await ensureSeeded();
  const cfg = await getPlatformMetaRuntimeConfig();
  const state = randomBytes(24).toString("hex");
  const expires = new Date(Date.now() + 15 * 60_000).toISOString();
  await sql(
    `insert into whatsapp_oauth_states (state, account_id, created_by, expires_at)
     values ($1,$2,$3,$4)`,
    [state, input.accountId, input.userId ?? null, expires],
  );
  return {
    state,
    appId: cfg.meta_app_id || "",
    configId: cfg.embedded_signup_config_id || "",
    configured: Boolean(
      cfg.meta_app_id && cfg.meta_app_secret && cfg.embedded_signup_config_id,
    ),
  };
}

export async function consumeWhatsAppOAuthState(state: string, accountId: string) {
  await ensureSeeded();
  const row = await sqlOne<{ state: string; account_id: string }>(
    `delete from whatsapp_oauth_states
     where state = $1 and account_id = $2 and expires_at > now()
     returning state, account_id`,
    [state, accountId],
  );
  return Boolean(row);
}

type GraphError = { message?: string; code?: number; error_subcode?: number };

async function graphGetJson<T>(
  path: string,
  accessToken: string,
  search?: Record<string, string>,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const version = waGraphVersion();
  const url = new URL(`https://graph.facebook.com/${version}${path}`);
  if (search) {
    for (const [k, v] of Object.entries(search)) url.searchParams.set(k, v);
  }
  url.searchParams.set("access_token", accessToken);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    const json = (await res.json().catch(() => ({}))) as T & { error?: GraphError };
    if (!res.ok || json.error) {
      return {
        ok: false,
        error: json.error?.message || `graph_http_${res.status}`,
      };
    }
    return { ok: true, data: json };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "graph_fetch_failed" };
  }
}

export type DiscoveredWaAsset = {
  waba_id: string;
  phone_number_id: string;
  display_number?: string;
};

/**
 * Discover WABA + phone numbers reachable with the exchanged user token.
 * Injectable fetch path for tests via optional overrides.
 */
export async function discoverWhatsAppAssetsWithToken(
  accessToken: string,
  deps?: {
    graphGet?: typeof graphGetJson;
  },
): Promise<
  | { ok: true; assets: DiscoveredWaAsset[] }
  | { ok: false; error: string }
> {
  const get = deps?.graphGet || graphGetJson;
  const assets: DiscoveredWaAsset[] = [];

  // Primary: shared WABAs on the user token (Embedded Signup).
  const wabas = await get<{
    data?: Array<{
      id?: string;
      phone_numbers?: {
        data?: Array<{ id?: string; display_phone_number?: string }>;
      };
    }>;
  }>("/me/whatsapp_business_accounts", accessToken, {
    fields: "id,name,phone_numbers{id,display_phone_number}",
  });

  if (!wabas.ok) {
    return { ok: false, error: wabas.error || "graph_discovery_failed" };
  }

  if (Array.isArray(wabas.data.data)) {
    for (const waba of wabas.data.data) {
      if (!waba.id) continue;
      const phones = waba.phone_numbers?.data || [];
      for (const phone of phones) {
        if (!phone.id) continue;
        assets.push({
          waba_id: waba.id,
          phone_number_id: phone.id,
          display_number: phone.display_phone_number || undefined,
        });
      }
    }
  }

  return { ok: true, assets };
}

/**
 * Verify claimed WABA/phone against the token (must be readable + phone under WABA).
 */
export async function verifyClaimedWhatsAppAssets(input: {
  accessToken: string;
  wabaId: string;
  phoneNumberId: string;
  deps?: { graphGet?: typeof graphGetJson };
}): Promise<
  | { ok: true; display_number?: string }
  | { ok: false; error: string }
> {
  const get = input.deps?.graphGet || graphGetJson;
  const wabaId = input.wabaId.trim();
  const phoneId = input.phoneNumberId.trim();
  if (!wabaId || !phoneId) {
    return { ok: false, error: "waba_assets_required" };
  }

  const waba = await get<{ id?: string }>(`/${wabaId}`, input.accessToken, {
    fields: "id",
  });
  if (!waba.ok) {
    return { ok: false, error: "asset_not_authorized" };
  }
  if (waba.data.id && waba.data.id !== wabaId) {
    return { ok: false, error: "asset_mismatch" };
  }

  const phones = await get<{
    data?: Array<{ id?: string; display_phone_number?: string }>;
  }>(`/${wabaId}/phone_numbers`, input.accessToken, {
    fields: "id,display_phone_number",
  });
  if (!phones.ok) {
    return { ok: false, error: "asset_not_authorized" };
  }
  const match = (phones.data.data || []).find((p) => p.id === phoneId);
  if (!match) {
    return { ok: false, error: "asset_mismatch" };
  }

  const phone = await get<{ id?: string; display_phone_number?: string }>(
    `/${phoneId}`,
    input.accessToken,
    { fields: "id,display_phone_number" },
  );
  if (!phone.ok) {
    return { ok: false, error: "asset_not_authorized" };
  }

  return {
    ok: true,
    display_number: match.display_phone_number || phone.data.display_phone_number || undefined,
  };
}

export async function debugEmbeddedSignupToken(input: {
  accessToken: string;
  appId: string;
  appSecret: string;
  deps?: { graphGet?: typeof graphGetJson };
}): Promise<
  | { ok: true; expires_at: string | null; is_valid: boolean }
  | { ok: false; error: string }
> {
  const get = input.deps?.graphGet || graphGetJson;
  const appToken = `${input.appId}|${input.appSecret}`;
  const result = await get<{
    data?: {
      app_id?: string;
      is_valid?: boolean;
      expires_at?: number;
      error?: GraphError;
    };
  }>("/debug_token", appToken, { input_token: input.accessToken });
  if (!result.ok) return { ok: false, error: result.error };
  const data = result.data.data;
  if (!data?.is_valid) {
    return { ok: false, error: data?.error?.message || "token_invalid" };
  }
  if (data.app_id && data.app_id !== input.appId) {
    return { ok: false, error: "token_app_mismatch" };
  }
  const expiresAt =
    typeof data.expires_at === "number" && data.expires_at > 0
      ? new Date(data.expires_at * 1000).toISOString()
      : null;
  return { ok: true, expires_at: expiresAt, is_valid: true };
}

/**
 * Resolve assets: prefer Graph discovery; if client claims IDs, they must verify.
 */
export async function resolveVerifiedWhatsAppAssets(input: {
  accessToken: string;
  claimedWabaId?: string;
  claimedPhoneNumberId?: string;
  claimedDisplayNumber?: string;
  deps?: { graphGet?: typeof graphGetJson };
}): Promise<
  | {
      ok: true;
      waba_id: string;
      phone_number_id: string;
      display_number?: string;
      source: "claimed_verified" | "discovered";
    }
  | { ok: false; error: string }
> {
  const claimedWaba = input.claimedWabaId?.trim() || "";
  const claimedPhone = input.claimedPhoneNumberId?.trim() || "";

  if (claimedWaba && claimedPhone) {
    const verified = await verifyClaimedWhatsAppAssets({
      accessToken: input.accessToken,
      wabaId: claimedWaba,
      phoneNumberId: claimedPhone,
      deps: input.deps,
    });
    if (!verified.ok) return verified;
    return {
      ok: true,
      waba_id: claimedWaba,
      phone_number_id: claimedPhone,
      // Prefer Graph-verified display; client value is fallback only.
      display_number: verified.display_number || input.claimedDisplayNumber?.trim() || undefined,
      source: "claimed_verified",
    };
  }

  const discovered = await discoverWhatsAppAssetsWithToken(input.accessToken, input.deps);
  if (!discovered.ok) return discovered;
  if (discovered.assets.length === 0) {
    return { ok: false, error: "waba_assets_required" };
  }

  // Partial claim: must uniquely match a discovered pair.
  if (claimedWaba || claimedPhone) {
    const matches = discovered.assets.filter(
      (a) =>
        (!claimedWaba || a.waba_id === claimedWaba) &&
        (!claimedPhone || a.phone_number_id === claimedPhone),
    );
    if (matches.length === 0) {
      return { ok: false, error: "asset_mismatch" };
    }
    if (matches.length > 1) {
      return { ok: false, error: "asset_ambiguous" };
    }
    const match = matches[0]!;
    return {
      ok: true,
      waba_id: match.waba_id,
      phone_number_id: match.phone_number_id,
      display_number: match.display_number || input.claimedDisplayNumber?.trim() || undefined,
      source: "discovered",
    };
  }

  if (discovered.assets.length > 1) {
    // Do not silently bind an arbitrary WABA/phone — client must claim IDs.
    return { ok: false, error: "asset_ambiguous" };
  }

  const only = discovered.assets[0]!;
  return {
    ok: true,
    waba_id: only.waba_id,
    phone_number_id: only.phone_number_id,
    display_number: only.display_number,
    source: "discovered",
  };
}

export async function exchangeEmbeddedSignupCode(input: {
  accountId: string;
  code: string;
  phoneNumberId?: string;
  wabaId?: string;
  displayNumber?: string;
  /** Test seam — inject Graph/token exchange. */
  deps?: {
    exchangeCode?: (args: {
      code: string;
      appId: string;
      appSecret: string;
    }) => Promise<
      | { ok: true; access_token: string; expires_in?: number }
      | { ok: false; error: string }
    >;
    graphGet?: typeof graphGetJson;
  };
}) {
  const platform = await getPlatformMetaRuntimeConfig();
  const appId = platform.meta_app_id;
  const appSecret = platform.meta_app_secret;
  if (!appId || !appSecret) {
    return { ok: false as const, error: "meta_app_not_configured" };
  }

  const exchange =
    input.deps?.exchangeCode ||
    (async (args: { code: string; appId: string; appSecret: string }) => {
      const tokenUrl = new URL(
        `https://graph.facebook.com/${waGraphVersion()}/oauth/access_token`,
      );
      tokenUrl.searchParams.set("client_id", args.appId);
      tokenUrl.searchParams.set("client_secret", args.appSecret);
      tokenUrl.searchParams.set("code", args.code);
      const tokenRes = await fetch(tokenUrl, { signal: AbortSignal.timeout(20_000) });
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: { message?: string };
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return {
          ok: false as const,
          error: tokenJson.error?.message || `token_exchange_${tokenRes.status}`,
        };
      }
      return {
        ok: true as const,
        access_token: tokenJson.access_token,
        expires_in: tokenJson.expires_in,
      };
    });

  const exchanged = await exchange({
    code: input.code,
    appId,
    appSecret,
  });
  if (!exchanged.ok) {
    return { ok: false as const, error: exchanged.error };
  }

  const debugged = await debugEmbeddedSignupToken({
    accessToken: exchanged.access_token,
    appId,
    appSecret,
    deps: input.deps,
  });
  if (!debugged.ok) {
    return { ok: false as const, error: debugged.error };
  }

  const resolved = await resolveVerifiedWhatsAppAssets({
    accessToken: exchanged.access_token,
    claimedWabaId: input.wabaId,
    claimedPhoneNumberId: input.phoneNumberId,
    claimedDisplayNumber: input.displayNumber,
    deps: input.deps,
  });
  if (!resolved.ok) {
    return { ok: false as const, error: resolved.error };
  }

  const ownedElsewhere = await findWaAssetOwnedElsewhere({
    accountId: input.accountId,
    phoneNumberId: resolved.phone_number_id,
    wabaId: resolved.waba_id,
  });
  if (ownedElsewhere) {
    return { ok: false as const, error: "wa_asset_owned_by_other_account" };
  }

  let tokenExpiresAt: string | null = debugged.expires_at;
  if (!tokenExpiresAt && typeof exchanged.expires_in === "number" && exchanged.expires_in > 0) {
    tokenExpiresAt = new Date(Date.now() + exchanged.expires_in * 1000).toISOString();
  }

  await saveWaCloudConfig({
    accountId: input.accountId,
    accessToken: exchanged.access_token,
    phoneNumberId: resolved.phone_number_id,
    wabaId: resolved.waba_id,
    displayNumber: resolved.display_number || undefined,
    tokenExpiresAt,
    mode: "live",
  });

  return {
    ok: true as const,
    waba_id: resolved.waba_id,
    phone_number_id: resolved.phone_number_id,
    display_number: resolved.display_number || null,
    asset_source: resolved.source,
    token_expires_at: tokenExpiresAt,
    // Never expose access_token
  };
}
