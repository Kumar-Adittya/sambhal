import { randomBytes } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { saveWaCloudConfig } from "@/lib/whatsapp/cloud-api";

/**
 * Meta WhatsApp Embedded Signup helpers.
 * Live completion requires Meta App Embedded Signup config_id and App Review.
 * Tokens are stored via existing saveWaCloudConfig encryption.
 */

export function embeddedSignupConfigured() {
  return Boolean(
    process.env.META_APP_ID?.trim() &&
      process.env.META_APP_SECRET?.trim() &&
      process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim(),
  );
}

export async function createWhatsAppOAuthState(input: {
  accountId: string;
  userId?: string | null;
}) {
  await ensureSeeded();
  const state = randomBytes(24).toString("hex");
  const expires = new Date(Date.now() + 15 * 60_000).toISOString();
  await sql(
    `insert into whatsapp_oauth_states (state, account_id, created_by, expires_at)
     values ($1,$2,$3,$4)`,
    [state, input.accountId, input.userId ?? null, expires],
  );
  return {
    state,
    appId: process.env.META_APP_ID?.trim() || "",
    configId: process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim() || "",
    configured: embeddedSignupConfigured(),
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

export async function exchangeEmbeddedSignupCode(input: {
  accountId: string;
  code: string;
  phoneNumberId?: string;
  wabaId?: string;
  displayNumber?: string;
}) {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    return { ok: false as const, error: "meta_app_not_configured" };
  }
  if (!input.phoneNumberId || !input.wabaId) {
    return { ok: false as const, error: "waba_assets_required" };
  }

  const tokenUrl = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", appId);
  tokenUrl.searchParams.set("client_secret", appSecret);
  tokenUrl.searchParams.set("code", input.code);

  const tokenRes = await fetch(tokenUrl, { signal: AbortSignal.timeout(20_000) });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    error?: { message?: string };
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    return {
      ok: false as const,
      error: tokenJson.error?.message || `token_exchange_${tokenRes.status}`,
    };
  }

  await saveWaCloudConfig({
    accountId: input.accountId,
    accessToken: tokenJson.access_token,
    phoneNumberId: input.phoneNumberId,
    wabaId: input.wabaId,
    displayNumber: input.displayNumber || undefined,
    mode: "live",
  });

  return { ok: true as const };
}
