import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  graphApiVersion,
  graphBaseUrl,
  graphGet,
  metaAppId,
  metaAppSecret,
  META_OAUTH_SCOPES,
  metaOAuthConfigured,
  REQUIRED_LEADGEN_SCOPES,
} from "@/lib/ads/graph";
import { encryptMetaToken, hintMetaToken, decryptMetaToken } from "@/lib/ads/token-crypto";
import { upsertMetaConnection, getMetaConnection } from "@/lib/ads/meta";
import { writeMetaAudit } from "@/lib/ads/audit";

const STATE_TTL_MS = 15 * 60 * 1000;

export function oauthRedirectUri(requestOrigin?: string | null) {
  const configured = process.env.META_OAUTH_REDIRECT_URI?.trim();
  if (configured) return configured;
  const appOrigin =
    process.env.APP_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    requestOrigin ||
    "";
  if (!appOrigin) return "";
  return `${appOrigin.replace(/\/$/, "")}/api/ads/oauth/callback`;
}

export async function createOAuthState(input: {
  accountId: string;
  actorUserId?: string | null;
  redirectPath?: string;
}) {
  await ensureSeeded();
  const state = randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + STATE_TTL_MS);
  await sql(
    `insert into meta_oauth_states (account_id, actor_user_id, state, redirect_path, expires_at)
     values ($1::uuid, nullif($2,'')::uuid, $3, $4, $5)`,
    [
      input.accountId,
      input.actorUserId || "",
      state,
      input.redirectPath || "/portal/ads",
      expires.toISOString(),
    ],
  );
  return { state, expiresAt: expires };
}

export async function consumeOAuthState(state: string) {
  await ensureSeeded();
  const row = await sqlOne<{
    id: string;
    account_id: string;
    actor_user_id: string | null;
    redirect_path: string;
    expires_at: string;
    consumed_at: string | null;
  }>(
    `select id, account_id, actor_user_id, redirect_path, expires_at, consumed_at
     from meta_oauth_states where state=$1`,
    [state],
  );
  if (!row) return { ok: false as const, error: "invalid_state" };
  if (row.consumed_at) return { ok: false as const, error: "state_reused" };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false as const, error: "state_expired" };
  }
  await sql(`update meta_oauth_states set consumed_at=now() where id=$1`, [row.id]);
  return {
    ok: true as const,
    accountId: row.account_id,
    actorUserId: row.actor_user_id,
    redirectPath: row.redirect_path || "/portal/ads",
  };
}

export function buildAuthorizationUrl(input: {
  state: string;
  redirectUri: string;
}) {
  if (!metaOAuthConfigured()) {
    return { ok: false as const, error: "meta_app_not_configured" };
  }
  const url = new URL(`https://www.facebook.com/${graphApiVersion()}/dialog/oauth`);
  url.searchParams.set("client_id", metaAppId());
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("response_type", "code");

  const configId = process.env.META_LOGIN_CONFIG_ID?.trim();
  if (configId) {
    // Facebook Login for Business configuration (official)
    url.searchParams.set("config_id", configId);
  } else {
    url.searchParams.set("scope", META_OAUTH_SCOPES.join(","));
  }
  return { ok: true as const, url: url.toString() };
}

async function exchangeCodeForToken(code: string, redirectUri: string) {
  const url = new URL(`${graphBaseUrl()}/oauth/access_token`);
  url.searchParams.set("client_id", metaAppId());
  url.searchParams.set("client_secret", metaAppSecret());
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("code", code);
  const res = await fetch(url.toString());
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    token_type?: string;
    expires_in?: number;
    error?: { message?: string };
  };
  if (!res.ok || !json.access_token) {
    return {
      ok: false as const,
      error: json.error?.message || `token_exchange_failed_${res.status}`,
    };
  }
  return {
    ok: true as const,
    accessToken: json.access_token,
    tokenType: json.token_type || "bearer",
    expiresIn: json.expires_in ?? null,
  };
}

async function exchangeLongLivedUserToken(shortLived: string) {
  const url = new URL(`${graphBaseUrl()}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", metaAppId());
  url.searchParams.set("client_secret", metaAppSecret());
  url.searchParams.set("fb_exchange_token", shortLived);
  const res = await fetch(url.toString());
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    token_type?: string;
    expires_in?: number;
    error?: { message?: string };
  };
  if (!res.ok || !json.access_token) {
    // Keep short-lived if exchange fails (still usable briefly)
    return {
      ok: true as const,
      accessToken: shortLived,
      expiresIn: null as number | null,
      longLived: false,
    };
  }
  return {
    ok: true as const,
    accessToken: json.access_token,
    expiresIn: json.expires_in ?? null,
    longLived: true,
  };
}

async function debugToken(inputToken: string) {
  const appToken = `${metaAppId()}|${metaAppSecret()}`;
  const result = await graphGet<{
    data?: {
      app_id?: string;
      type?: string;
      is_valid?: boolean;
      scopes?: string[];
      user_id?: string;
      expires_at?: number;
      error?: { message?: string; code?: number };
    };
  }>("/debug_token", appToken, { input_token: inputToken });
  if (!result.ok) return { ok: false as const, error: result.error.message };
  return { ok: true as const, data: result.data.data };
}

export async function completeOAuthCallback(input: {
  code: string;
  state: string;
  redirectUri: string;
}) {
  const state = await consumeOAuthState(input.state);
  if (!state.ok) {
    return { ok: false as const, error: state.error, redirectPath: "/portal/ads" };
  }

  const exchanged = await exchangeCodeForToken(input.code, input.redirectUri);
  if (!exchanged.ok) {
    await writeMetaAudit({
      accountId: state.accountId,
      actorUserId: state.actorUserId,
      action: "oauth_exchange_failed",
      detail: { error: exchanged.error },
    });
    return {
      ok: false as const,
      error: exchanged.error,
      accountId: state.accountId,
      redirectPath: state.redirectPath,
    };
  }

  const longLived = await exchangeLongLivedUserToken(exchanged.accessToken);
  const token = longLived.accessToken;
  const debug = await debugToken(token);
  const scopes = debug.ok ? debug.data?.scopes || [] : [];
  const missing = REQUIRED_LEADGEN_SCOPES.filter((s) => !scopes.includes(s));
  const expiresAt =
    longLived.expiresIn != null
      ? new Date(Date.now() + longLived.expiresIn * 1000)
      : debug.ok && debug.data?.expires_at
        ? new Date(debug.data.expires_at * 1000)
        : null;

  let connectionStatus: "connected" | "permission_required" | "error" = "connected";
  if (debug.ok && debug.data?.is_valid === false) connectionStatus = "error";
  else if (missing.length) connectionStatus = "permission_required";

  const connection = await upsertMetaConnection(state.accountId, {
    mode: "live",
    access_token: token,
    token_expires_at: expiresAt?.toISOString() || null,
    oauth_user_id: debug.ok ? debug.data?.user_id || null : null,
    granted_scopes: scopes,
    connection_status: connectionStatus,
    token_type: exchanged.tokenType || "bearer",
  });

  await writeMetaAudit({
    accountId: state.accountId,
    actorUserId: state.actorUserId,
    action: "oauth_connected",
    entityType: "meta_ad_connection",
    entityId: (connection as { id?: string } | null)?.id || null,
    detail: {
      scopes,
      missing_scopes: missing,
      connection_status: connectionStatus,
      long_lived: longLived.longLived,
      // never log token
      credentials_hint: hintMetaToken(token),
    },
  });

  return {
    ok: true as const,
    accountId: state.accountId,
    redirectPath: state.redirectPath,
    connectionStatus,
    missingScopes: missing,
    scopes,
  };
}

export async function getDecryptedUserToken(accountId: string) {
  await ensureSeeded();
  const row = await sqlOne<{
    credentials_encrypted: string | null;
    mode: string;
    connection_status: string;
    token_expires_at: string | null;
  }>(
    `select credentials_encrypted, mode, connection_status, token_expires_at
     from meta_ad_connections where account_id=$1`,
    [accountId],
  );
  if (!row?.credentials_encrypted) return null;
  if (row.mode !== "live") return null;
  const token = decryptMetaToken(row.credentials_encrypted);
  return token
    ? {
        token,
        status: row.connection_status,
        expiresAt: row.token_expires_at,
      }
    : null;
}

/** HMAC helper for webhook signature verification (X-Hub-Signature-256). */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = metaAppSecret();
  if (!secret) return false;
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const provided = signatureHeader.slice("sha256=".length);
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(provided, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export { metaOAuthConfigured, encryptMetaToken, decryptMetaToken, getMetaConnection };
