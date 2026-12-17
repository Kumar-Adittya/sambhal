import { waGraphVersion } from "@/lib/whatsapp/graph-version";
import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import {
  decryptPortalCredentials,
  encryptPortalCredentials,
} from "@/lib/integrations/portals/crypto";
import { safeLogMeta } from "@/lib/integrations/portals/pii";
import { logWarn } from "@/lib/observability/logger";

export type WaSendResult =
  | {
      ok: true;
      mode: "demo";
      delivery_status: "demo_simulated";
      provider_message_id: null;
      simulated: true;
    }
  | {
      ok: true;
      mode: "live";
      delivery_status: "sent" | "queued";
      provider_message_id: string | null;
      simulated: false;
    }
  | {
      ok: false;
      mode: "demo" | "live";
      delivery_status: "failed";
      error: string;
      code?: string;
      simulated: boolean;
    };

type WaCreds = {
  access_token?: string;
  webhook_verify_token?: string;
  app_secret?: string;
  phone_number_id?: string;
  waba_id?: string;
};

function isWhatsAppAuthError(message: string, status?: number) {
  if (status === 401 || status === 403) return true;
  return /authenticat|oauth|access token|session has expired|error validating/i.test(message);
}

async function markWhatsAppReauthRequired(accountId: string, detail: string) {
  await sql(
    `update account_wa set
       reauth_required_at = coalesce(reauth_required_at, now()),
       last_wa_error = $2,
       updated_at = now()
     where account_id=$1`,
    [accountId, detail.slice(0, 500)],
  ).catch(() => undefined);
}

async function failLiveSendFromGraph(input: {
  accountId: string;
  status: number;
  message: string;
}): Promise<Extract<WaSendResult, { ok: false }>> {
  if (isWhatsAppAuthError(input.message, input.status)) {
    await markWhatsAppReauthRequired(input.accountId, input.message);
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error:
        "WhatsApp authentication failed. Reconnect WhatsApp in Settings and save a new access token.",
      code: "reauth_required",
      simulated: false,
    };
  }
  return {
    ok: false,
    mode: "live",
    delivery_status: "failed",
    error: input.message,
    simulated: false,
  };
}

async function loadEncryptedBlob(accountId: string) {
  return sqlOne<{
    access_token_encrypted: string | null;
    webhook_verify_token_encrypted: string | null;
    app_secret_encrypted: string | null;
    phone_number_id: string | null;
    waba_id: string | null;
    token_hint: string | null;
  }>(`select * from wa_credentials where account_id=$1`, [accountId]);
}

export type WaAdminGate = {
  suspended_by_admin: boolean;
  reauth_required: boolean;
  connection_status: string;
  mode: string;
  last_wa_error: string | null;
  /** Live Meta send allowed only when live+connected and not suspended/reauth. */
  live_outbound_allowed: boolean;
  block_reason: "suspended_by_admin" | "reauth_required" | null;
};

/** Durable admin gates independent of Graph connectivity. */
export async function getWaAdminGate(accountId: string): Promise<WaAdminGate> {
  await ensureSeeded();
  const wa = await sqlOne<{
    suspended_by_admin: boolean | null;
    reauth_required_at: string | null;
    connection_status: string | null;
    mode: string | null;
    last_wa_error: string | null;
  }>(
    `select suspended_by_admin, reauth_required_at, connection_status, mode, last_wa_error
     from account_wa where account_id=$1`,
    [accountId],
  );
  const suspended = Boolean(wa?.suspended_by_admin);
  const reauth = Boolean(wa?.reauth_required_at);
  const connection_status = wa?.connection_status ?? "disconnected";
  const mode = wa?.mode ?? "demo";
  const block_reason = suspended
    ? ("suspended_by_admin" as const)
    : reauth
      ? ("reauth_required" as const)
      : null;
  return {
    suspended_by_admin: suspended,
    reauth_required: reauth,
    connection_status,
    mode,
    last_wa_error: wa?.last_wa_error ?? null,
    live_outbound_allowed:
      mode === "live" && connection_status === "connected" && !suspended && !reauth,
    block_reason,
  };
}

function rejectLiveAdminBlock(gate: WaAdminGate): WaSendResult | null {
  if (!gate.block_reason) return null;
  return {
    ok: false,
    mode: "live",
    delivery_status: "failed",
    error: gate.block_reason,
    simulated: false,
  };
}

/** PGlite returns Date for timestamptz; Postgres drivers may return string. */
function timestampToIso(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function getWaCredentialPublicStatus(accountId: string) {
  await ensureSeeded();
  const wa = await sqlOne<{
    display_number: string | null;
    connection_status: string;
    phone_number_id: string | null;
    waba_id: string | null;
    mode: string | null;
    token_expires_at: string | Date | null;
    last_connection_test_at: string | Date | null;
    last_connection_test_ok: boolean | null;
    webhook_verify_token_hint: string | null;
    suspended_by_admin: boolean | null;
    reauth_required_at: string | Date | null;
    last_wa_error: string | null;
  }>(`select * from account_wa where account_id=$1`, [accountId]);
  const cred = await loadEncryptedBlob(accountId);
  const suspended = Boolean(wa?.suspended_by_admin);
  const reauth = Boolean(wa?.reauth_required_at);
  const tokenExpiresAt = timestampToIso(wa?.token_expires_at);
  const lastConnectionTestAt = timestampToIso(wa?.last_connection_test_at);
  return {
    configured: Boolean(cred?.access_token_encrypted),
    token_hint: cred?.token_hint ?? null,
    phone_number_id: wa?.phone_number_id || cred?.phone_number_id || null,
    waba_id: wa?.waba_id || cred?.waba_id || null,
    display_number: wa?.display_number ?? null,
    connection_status: suspended
      ? "suspended"
      : reauth && wa?.connection_status === "connected"
        ? "reauth_required"
        : (wa?.connection_status ?? "disconnected"),
    raw_connection_status: wa?.connection_status ?? "disconnected",
    suspended_by_admin: suspended,
    reauth_required: reauth,
    status_message: suspended
      ? "Suspended by Super Admin. Contact support — Test connection cannot clear this."
      : reauth
        ? "Reauthorization required. Save a new access token to clear this flag."
        : null,
    mode: wa?.mode ?? "demo",
    token_expires_at: tokenExpiresAt,
    token_expiring_soon: tokenExpiresAt
      ? new Date(tokenExpiresAt).getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000
      : false,
    last_connection_test_at: lastConnectionTestAt,
    last_connection_test_ok: wa?.last_connection_test_ok ?? null,
    webhook_verify_token_configured: Boolean(cred?.webhook_verify_token_encrypted),
    webhook_verify_token_hint: wa?.webhook_verify_token_hint ?? null,
    app_secret_configured: Boolean(cred?.app_secret_encrypted),
    last_wa_error: wa?.last_wa_error ?? null,
    secrets: null as null,
  };
}

/** True when platform env/DB or any tenant has an app secret for webhook HMAC. */
export async function hasWhatsAppWebhookAppSecretConfigured(): Promise<boolean> {
  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const platform = await getPlatformMetaRuntimeConfig();
  if (platform.whatsapp_app_secret || platform.meta_app_secret) return true;
  await ensureSeeded();
  const row = await sqlOne<{ ok: boolean }>(
    `select true as ok from wa_credentials where app_secret_encrypted is not null limit 1`,
  );
  return Boolean(row?.ok);
}

/**
 * Meta webhook signature check.
 *
 * Accepted secrets:
 * 1. The platform Meta app secret (WHATSAPP_APP_SECRET / META_APP_SECRET, env or Super Admin).
 * 2. A tenant's own app secret (manual / own-app tenants) — ONLY when every change in the
 *    payload routes to that same tenant by phone_number_id (or WABA). A tenant secret can
 *    never authenticate events for another tenant's phone/WABA or for unmapped assets.
 *
 * There is deliberately no "try every tenant secret" fallback: that would let any tenant
 * who stored an app secret forge events into another tenant's inbox.
 */
export async function verifyWhatsAppWebhookSignatureMultiTenant(
  rawBody: string,
  signatureHeader: string | null,
): Promise<boolean> {
  const { verifyMetaWebhookSignature } = await import(
    "@/lib/communications/meta-signature"
  );
  const tried = new Set<string>();
  const trySecret = (secret: string | null | undefined) => {
    const s = secret?.trim();
    if (!s || tried.has(s)) return false;
    tried.add(s);
    return verifyMetaWebhookSignature(rawBody, signatureHeader, s);
  };

  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const platform = await getPlatformMetaRuntimeConfig();
  if (trySecret(platform.whatsapp_app_secret)) return true;
  if (trySecret(platform.meta_app_secret)) return true;

  const owner = await resolveSingleWebhookPayloadOwner(rawBody);
  if (!owner) return false;
  const creds = await getWaCredentialsServerOnly(owner);
  return trySecret(creds?.app_secret);
}

/**
 * Returns the one account that owns every change in a webhook payload, or null when the
 * payload is unparseable, references unmapped assets, or spans more than one account.
 */
export async function resolveSingleWebhookPayloadOwner(rawBody: string): Promise<string | null> {
  let parsed: {
    entry?: { id?: string; changes?: { value?: { metadata?: { phone_number_id?: string } } }[] }[];
  };
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const entries = parsed.entry || [];
  if (!entries.length) return null;
  const owners = new Set<string>();
  for (const entry of entries) {
    const changes = entry.changes?.length ? entry.changes : [{}];
    for (const change of changes) {
      const phoneNumberId = change.value?.metadata?.phone_number_id?.trim();
      const wabaId = entry.id?.trim();
      let accountId: string | null = null;
      if (phoneNumberId) {
        const rows = await sql<{ account_id: string }>(
          `select account_id from account_wa where phone_number_id=$1
           union
           select account_id from wa_credentials where phone_number_id=$1`,
          [phoneNumberId],
        );
        if (rows.length !== 1) return null;
        accountId = rows[0]!.account_id;
      } else if (wabaId) {
        const rows = await sql<{ account_id: string }>(
          `select account_id from account_wa where waba_id=$1
           union
           select account_id from wa_credentials where waba_id=$1`,
          [wabaId],
        );
        if (rows.length !== 1) return null;
        accountId = rows[0]!.account_id;
      }
      if (!accountId) return null;
      owners.add(accountId);
      if (owners.size > 1) return null;
    }
  }
  return owners.size === 1 ? [...owners][0]! : null;
}

function decryptField(blob: string | null | undefined): string | null {
  if (!blob) return null;
  if (blob.startsWith("v1:")) {
    const data = decryptPortalCredentials(blob);
    return data?.value ?? null;
  }
  // Legacy vault: base64 from earlier storeAccessToken
  if (blob.startsWith("vault:")) {
    try {
      return Buffer.from(blob.slice(6), "base64").toString("utf8");
    } catch {
      return null;
    }
  }
  return null;
}

export async function getWaCredentialsServerOnly(accountId: string): Promise<WaCreds | null> {
  const row = await loadEncryptedBlob(accountId);
  if (!row) return null;
  return {
    access_token: decryptField(row.access_token_encrypted) || undefined,
    webhook_verify_token: decryptField(row.webhook_verify_token_encrypted) || undefined,
    app_secret: decryptField(row.app_secret_encrypted) || undefined,
    phone_number_id: row.phone_number_id || undefined,
    waba_id: row.waba_id || undefined,
  };
}

/**
 * Demo tenants may still connect Live Cloud API. When mode is live + connected with
 * credentials, inbox/outbound must hit Meta — not force demo_simulated.
 */
export async function shouldForceWhatsAppDemo(
  accountId: string,
  accountIsDemo: boolean,
): Promise<boolean> {
  if (!accountIsDemo) return false;
  const wa = await sqlOne<{ mode: string | null; connection_status: string }>(
    `select mode, connection_status from account_wa where account_id=$1`,
    [accountId],
  );
  if (wa?.mode !== "live" || wa.connection_status !== "connected") return true;
  const creds = await getWaCredentialsServerOnly(accountId);
  return !(creds?.access_token && creds.phone_number_id);
}

/** @internal Test hook: invoked at the start of each save TX attempt (after merge). */
let waSaveTxTestHook:
  | ((ctx: { attempt: number; accountId: string }) => Promise<void>)
  | null = null;

/** @internal Reset via tests only. */
export function __setWaSaveTxTestHook(
  hook: typeof waSaveTxTestHook,
): void {
  waSaveTxTestHook = hook;
}

export class WaAssetOwnedElsewhereError extends Error {
  constructor(public readonly field: "phone_number_id" | "waba_id") {
    super(`wa_asset_owned_by_other_account:${field}`);
    this.name = "WaAssetOwnedElsewhereError";
  }
}

/**
 * One WhatsApp phone number / WABA may belong to only one Sambhaal workspace.
 * Checked before every save so a second tenant cannot claim (and receive webhooks for)
 * an asset that is already connected elsewhere.
 */
export async function findWaAssetOwnedElsewhere(input: {
  accountId: string;
  phoneNumberId?: string | null;
  wabaId?: string | null;
}): Promise<"phone_number_id" | "waba_id" | null> {
  // Demo seed placeholders ("demo-phone", "demo-waba") are shared across demo tenants.
  const real = (v?: string | null) => {
    const t = v?.trim();
    return t && !t.startsWith("demo") ? t : undefined;
  };
  const phone = real(input.phoneNumberId);
  const waba = real(input.wabaId);
  if (phone) {
    const row = await sqlOne<{ account_id: string }>(
      `select account_id from (
         select account_id from account_wa where phone_number_id=$1
         union select account_id from wa_credentials where phone_number_id=$1
         union select account_id from wa_phone_numbers where phone_number_id=$1
       ) owners where account_id <> $2 limit 1`,
      [phone, input.accountId],
    );
    if (row) return "phone_number_id";
  }
  if (waba) {
    const row = await sqlOne<{ account_id: string }>(
      `select account_id from (
         select account_id from account_wa where waba_id=$1
         union select account_id from wa_credentials where waba_id=$1
         union select account_id from wa_connections where waba_id=$1
       ) owners where account_id <> $2 limit 1`,
      [waba, input.accountId],
    );
    if (row) return "waba_id";
  }
  return null;
}

export async function saveWaCloudConfig(input: {
  accountId: string;
  accessToken?: string;
  webhookVerifyToken?: string;
  appSecret?: string;
  phoneNumberId?: string;
  wabaId?: string;
  displayNumber?: string;
  tokenExpiresAt?: string | null;
  mode?: "demo" | "live";
}) {
  await ensureSeeded();

  const ownedElsewhere = await findWaAssetOwnedElsewhere({
    accountId: input.accountId,
    phoneNumberId: input.phoneNumberId,
    wabaId: input.wabaId,
  });
  if (ownedElsewhere) throw new WaAssetOwnedElsewhereError(ownedElsewhere);

  const { dualWriteDefaultConnection, reconcileDefaultConnectionFromLegacy } =
    await import("@/lib/whatsapp/multi-connection");

  let attempt = 0;
  const runSaveTx = async () => {
    attempt += 1;
    // Phase 4.2.1 M1: re-read legacy credentials on every attempt so blank-field
    // merges never replay stale ciphertext after a concurrent save.
    const existing = await getWaCredentialsServerOnly(input.accountId);
    const access = input.accessToken?.trim() || existing?.access_token || "";
    const verify =
      input.webhookVerifyToken?.trim() || existing?.webhook_verify_token || "";
    const appSecret = input.appSecret?.trim() || existing?.app_secret || "";
    const phoneId =
      input.phoneNumberId?.trim() || existing?.phone_number_id || "";
    const waba = input.wabaId?.trim() || existing?.waba_id || "";

    const hint = access ? `****${access.slice(-4)}` : null;
    const accessEnc = access ? encryptPortalCredentials({ value: access }) : null;
    const verifyEnc = verify ? encryptPortalCredentials({ value: verify }) : null;
    const appSecretEnc = appSecret
      ? encryptPortalCredentials({ value: appSecret })
      : null;

    if (waSaveTxTestHook) {
      await waSaveTxTestHook({ attempt, accountId: input.accountId });
    }

    await withTransaction(async (tx) => {
      await tx.sql(
        `insert into wa_credentials
          (account_id, access_token_encrypted, token_hint, webhook_verify_token_encrypted,
           app_secret_encrypted, phone_number_id, waba_id, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,now())
         on conflict (account_id) do update set
           access_token_encrypted = excluded.access_token_encrypted,
           token_hint = excluded.token_hint,
           webhook_verify_token_encrypted = excluded.webhook_verify_token_encrypted,
           app_secret_encrypted = excluded.app_secret_encrypted,
           phone_number_id = excluded.phone_number_id,
           waba_id = excluded.waba_id,
           updated_at = now()`,
        [
          input.accountId,
          accessEnc,
          hint,
          verifyEnc,
          appSecretEnc,
          phoneId || null,
          waba || null,
        ],
      );

      await tx.sql(
        `insert into account_wa
          (account_id, phone_number_id, waba_id, display_number, connection_status, mode,
           webhook_verify_token_hint, token_expires_at, updated_at)
         values ($1,$2,$3,$4,'pending',$5,$6,$7::timestamptz,now())
         on conflict (account_id) do update set
           phone_number_id = coalesce(excluded.phone_number_id, account_wa.phone_number_id),
           waba_id = coalesce(excluded.waba_id, account_wa.waba_id),
           display_number = coalesce(excluded.display_number, account_wa.display_number),
           mode = excluded.mode,
           webhook_verify_token_hint = excluded.webhook_verify_token_hint,
           token_expires_at = coalesce(excluded.token_expires_at, account_wa.token_expires_at),
           updated_at = now()`,
        [
          input.accountId,
          phoneId || null,
          waba || null,
          input.displayNumber ?? null,
          input.mode || "live",
          verify ? "configured" : null,
          input.tokenExpiresAt ?? null,
        ],
      );

      // Reauth clears only when the tenant supplies a new access token.
      if (input.accessToken?.trim()) {
        await tx.sql(
          `update account_wa set reauth_required_at = null, updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
      }

      // Dual-write in same transaction; omit connectionStatus to preserve lifecycle.
      await dualWriteDefaultConnection(
        {
          accountId: input.accountId,
          wabaId: waba || null,
          phoneNumberId: phoneId || null,
          displayNumber: input.displayNumber ?? null,
          mode: input.mode || "live",
          tokenExpiresAt: input.tokenExpiresAt ?? null,
          accessTokenEncrypted: accessEnc,
          tokenHint: hint,
          webhookVerifyTokenEncrypted: verifyEnc,
          appSecretEncrypted: appSecretEnc,
          writeCredentials: true,
          clearReauth: Boolean(input.accessToken?.trim()),
          auditAction: "credentials.save",
        },
        tx,
      );

      await tx.sql(
        `insert into portal_audit_logs (account_id, action, entity_type, entity_id, detail)
         values ($1,'whatsapp.credentials.save','account_wa',$2,$3::jsonb)`,
        [
          input.accountId,
          input.accountId,
          JSON.stringify(
            safeLogMeta({
              phone_number_id: phoneId || null,
              waba_id: waba || null,
              has_token: Boolean(access),
              mode: input.mode || "live",
            }),
          ),
        ],
      );
    });
  };

  try {
    await runSaveTx();
  } catch (e) {
    logWarn("wa.credentials.save_tx_failed", {
      account_id: input.accountId,
      attempt,
      error: e instanceof Error ? e.message : "save_tx_failed",
    });
    // Concurrency-safe: one full atomic retry. Never rewrite legacy out-of-band
    // with this request's ciphertext (avoids stomping a newer concurrent save).
    try {
      await runSaveTx();
    } catch (retryErr) {
      logWarn("wa.credentials.save_tx_retry_failed", {
        account_id: input.accountId,
        attempt,
        error: retryErr instanceof Error ? retryErr.message : "save_tx_retry_failed",
      });
      // Shadow repair from whatever legacy currently holds (DB truth only).
      try {
        await reconcileDefaultConnectionFromLegacy(input.accountId);
      } catch (reconErr) {
        // L2: best-effort reconcile; log correlation only — never secrets/ciphertext.
        logWarn("wa.credentials.save_reconcile_failed", {
          account_id: input.accountId,
          attempt,
          correlation: "save_tx_retry_exhausted",
          error:
            reconErr instanceof Error
              ? reconErr.message.slice(0, 200)
              : "reconcile_failed",
        });
      }
      throw retryErr;
    }
  }

  return getWaCredentialPublicStatus(input.accountId);
}

/**
 * Connection test against Meta Graph API when live credentials exist.
 * Demo mode never claims Connected.
 * Admin suspension and reauth_required are durable — Graph success never clears them.
 */
export async function testWaConnection(accountId: string): Promise<{
  ok: boolean;
  mode: "demo" | "live";
  message: string;
  production_verified: boolean;
  suspended_by_admin?: boolean;
  reauth_required?: boolean;
  graph_reachable?: boolean;
}> {
  await ensureSeeded();
  const gate = await getWaAdminGate(accountId);
  const creds = await getWaCredentialsServerOnly(accountId);
  const mode = (gate.mode as "demo" | "live") || "demo";

  if (mode === "demo" || !creds?.access_token || !creds.phone_number_id) {
    const message =
      "Demo / incomplete credentials. Live Connected requires WhatsApp Cloud API access token + Phone Number ID and a successful Graph API call.";
    await sql(
      `update account_wa set
         connection_status='pending',
         last_connection_test_at=now(),
         last_connection_test_ok=false,
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );
    return {
      ok: false,
      mode: "demo",
      message,
      production_verified: false,
      suspended_by_admin: gate.suspended_by_admin,
      reauth_required: gate.reauth_required,
    };
  }

  const version = waGraphVersion();
  try {
    const url = `https://graph.facebook.com/${version}/${creds.phone_number_id}?fields=display_phone_number,verified_name`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${creds.access_token}` },
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      const err =
        typeof json.error === "object" && json.error && "message" in (json.error as object)
          ? String((json.error as { message: string }).message)
          : `Graph API HTTP ${res.status}`;
      await sql(
        `update account_wa set
           connection_status=case when suspended_by_admin then connection_status else 'error' end,
           last_connection_test_at=now(),
           last_connection_test_ok=false,
           updated_at=now()
         where account_id=$1`,
        [accountId],
      );
      return {
        ok: false,
        mode: "live",
        message: err,
        production_verified: false,
        suspended_by_admin: gate.suspended_by_admin,
        reauth_required: gate.reauth_required,
        graph_reachable: false,
      };
    }

    const display =
      typeof json.display_phone_number === "string" ? json.display_phone_number : null;

    if (gate.suspended_by_admin) {
      // Graph may be reachable; durable suspension must not be cleared or overridden.
      await sql(
        `update account_wa set
           display_number=coalesce($2, display_number),
           last_connection_test_at=now(),
           last_connection_test_ok=true,
           connection_status='error',
           last_wa_error='suspended_by_admin',
           suspended_by_admin=true,
           updated_at=now()
         where account_id=$1`,
        [accountId, display],
      );
      return {
        ok: false,
        mode: "live",
        message:
          "Graph API reachable, but this connection remains suspended by Super Admin. Unsuspend is required before live send.",
        production_verified: false,
        suspended_by_admin: true,
        reauth_required: gate.reauth_required,
        graph_reachable: true,
      };
    }

    if (gate.reauth_required) {
      // Do not mark connected / do not clear reauth_required_at on test success.
      await sql(
        `update account_wa set
           display_number=coalesce($2, display_number),
           last_connection_test_at=now(),
           last_connection_test_ok=true,
           last_wa_error='reauth_required',
           updated_at=now()
         where account_id=$1`,
        [accountId, display],
      );
      return {
        ok: false,
        mode: "live",
        message:
          "Graph API reachable, but reauthorization is required. Save a new access token to clear reauth before live send.",
        production_verified: false,
        suspended_by_admin: false,
        reauth_required: true,
        graph_reachable: true,
      };
    }

    await sql(
      `update account_wa set
         connection_status='connected',
         display_number=coalesce($2, display_number),
         last_connection_test_at=now(),
         last_connection_test_ok=true,
         mode='live',
         updated_at=now()
       where account_id=$1`,
      [accountId, display],
    );
    try {
      const { recordCertificationEvidence } = await import(
        "@/lib/whatsapp/certification-evidence"
      );
      await recordCertificationEvidence({
        accountId,
        wabaId: creds.waba_id,
        phoneNumberId: creds.phone_number_id,
        eventType: "meta_probe",
        source: "meta_graph",
        status: "ok",
        claimLive: true,
        simulated: false,
        forceDemo: false,
        detail: { display_phone_number_present: Boolean(display) },
        recordedBy: "test_wa_connection",
      });
    } catch {
      /* evidence must not break connection test */
    }
    return {
      ok: true,
      mode: "live",
      message: "WhatsApp Cloud API connection verified.",
      production_verified: true,
      suspended_by_admin: false,
      reauth_required: false,
      graph_reachable: true,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "connection_test_failed";
    await sql(
      `update account_wa set
         connection_status=case when suspended_by_admin then connection_status else 'error' end,
         last_connection_test_at=now(),
         last_connection_test_ok=false,
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );
    return {
      ok: false,
      mode: "live",
      message,
      production_verified: false,
      suspended_by_admin: gate.suspended_by_admin,
      reauth_required: gate.reauth_required,
      graph_reachable: false,
    };
  }
}

function normalizeWaId(waId: string) {
  const digits = waId.replace(/\D/g, "");
  // Prefer last 10 (Indian mobile) then full E.164-ish tail
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** Graph `to` expects country code; inbox often stores last-10 Indian mobiles. */
function toGraphRecipientId(waId: string) {
  const digits = waId.replace(/\D/g, "");
  if (!digits) return digits;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}

export async function isWaOptedOut(accountId: string, waId: string) {
  const normalized = normalizeWaId(waId);
  const full = waId.replace(/\D/g, "");
  const rows = await sql<{ wa_id: string }>(
    `select wa_id from wa_opt_outs where account_id=$1`,
    [accountId],
  );
  return rows.some((r) => {
    const stored = normalizeWaId(r.wa_id);
    return stored === normalized || r.wa_id === full || r.wa_id === normalized;
  });
}

export { normalizeWaId };

/**
 * Send text via WhatsApp Cloud API.
 * Demo: records demo_simulated — never claims delivered/read.
 * Live: only marks sent when Graph API accepts the message.
 */
export async function sendWhatsAppText(input: {
  accountId: string;
  toWaId: string;
  body: string;
  templateName?: string | null;
  forceDemo?: boolean;
  /** Phase 5: optional multi-connection routing */
  connectionId?: string | null;
  phoneNumberId?: string | null;
}): Promise<WaSendResult> {
  await ensureSeeded();
  const normalized = toGraphRecipientId(input.toWaId);
  if (await isWaOptedOut(input.accountId, normalized)) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: "recipient_opted_out",
      simulated: false,
    };
  }

  const { resolveWaSendContext } = await import("@/lib/whatsapp/gateway");
  const ctx = await resolveWaSendContext({
    accountId: input.accountId,
    connectionId: input.connectionId,
    phoneNumberId: input.phoneNumberId,
  });
  if (!input.forceDemo && ctx.gate.mode === "live") {
    const blocked = rejectLiveAdminBlock(ctx.gate);
    if (blocked) return blocked;
    if (ctx.blockReason === "disconnected" || ctx.blockReason === "connection_missing") {
      return {
        ok: false,
        mode: "live",
        delivery_status: "failed",
        error: ctx.blockReason,
        simulated: false,
      };
    }
  }
  const live =
    !input.forceDemo &&
    ctx.liveOutboundAllowed &&
    Boolean(ctx.accessToken && ctx.phoneNumberId);

  if (!live) {
    await sql(
      `insert into automation_execution_logs (account_id, status, detail, channel, message_preview)
       values ($1,'simulated',$2,'whatsapp',$3)`,
      [
        input.accountId,
        `DEMO WhatsApp text queued for ${normalized} (not delivered to Meta)`,
        input.body.slice(0, 180),
      ],
    );
    return {
      ok: true,
      mode: "demo",
      delivery_status: "demo_simulated",
      provider_message_id: null,
      simulated: true,
    };
  }

  const version = waGraphVersion();
  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${ctx.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: normalized,
          type: "text",
          text: { body: input.body },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const json = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return failLiveSendFromGraph({
        accountId: input.accountId,
        status: res.status,
        message: json.error?.message || `HTTP ${res.status}`,
      });
    }
    return {
      ok: true,
      mode: "live",
      delivery_status: "sent",
      provider_message_id: json.messages?.[0]?.id ?? null,
      simulated: false,
    };
  } catch (e) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: e instanceof Error ? e.message : "send_failed",
      simulated: false,
    };
  }
}

export type WaTemplateComponent = {
  type: "header" | "body" | "button";
  sub_type?: string;
  index?: number;
  parameters: Array<
    | { type: "text"; text: string }
    | { type: "image"; image: { link: string } }
    | { type: "document"; document: { link: string; filename?: string } }
  >;
};

/**
 * Subscribe this Meta app to the tenant WABA so inbound message webhooks are delivered.
 * Required even when outbound Graph sends already work.
 */
export async function subscribeWabaWebhookApps(accountId: string): Promise<{
  ok: boolean;
  message: string;
  apps?: Array<{ id?: string; name?: string }>;
}> {
  await ensureSeeded();
  const creds = await getWaCredentialsServerOnly(accountId);
  if (!creds?.access_token || !creds.waba_id) {
    return { ok: false, message: "missing_waba_or_token" };
  }
  const version = waGraphVersion();
  try {
    const postRes = await fetch(
      `https://graph.facebook.com/${version}/${creds.waba_id}/subscribed_apps`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${creds.access_token}` },
        signal: AbortSignal.timeout(20_000),
      },
    );
    const postJson = (await postRes.json()) as {
      success?: boolean;
      error?: { message?: string };
    };
    if (!postRes.ok) {
      return {
        ok: false,
        message: postJson.error?.message || `HTTP ${postRes.status}`,
      };
    }

    const getRes = await fetch(
      `https://graph.facebook.com/${version}/${creds.waba_id}/subscribed_apps`,
      {
        headers: { Authorization: `Bearer ${creds.access_token}` },
        signal: AbortSignal.timeout(20_000),
      },
    );
    const getJson = (await getRes.json()) as {
      data?: Array<{
        whatsapp_business_api_data?: { id?: string; name?: string };
        id?: string;
        name?: string;
      }>;
      error?: { message?: string };
    };
    if (!getRes.ok) {
      return {
        ok: Boolean(postJson.success),
        message:
          getJson.error?.message ||
          (postJson.success ? "subscribed_readback_failed" : "subscribe_failed"),
      };
    }
    const apps = (getJson.data || []).map((row) => {
      const meta = row.whatsapp_business_api_data || row;
      return { id: meta.id, name: meta.name };
    });
    return {
      ok: postJson.success !== false,
      message: apps.length ? `subscribed_apps_${apps.length}` : "subscribed",
      apps,
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "subscribe_failed",
    };
  }
}

/**
 * Register the Cloud API phone number (required before first send on some test/sandbox numbers).
 * Idempotent — Meta returns success if already registered.
 */
export async function registerWhatsAppCloudNumber(accountId: string): Promise<{
  ok: boolean;
  message: string;
  already_registered?: boolean;
}> {
  await ensureSeeded();
  const creds = await getWaCredentialsServerOnly(accountId);
  if (!creds?.access_token || !creds.phone_number_id) {
    return { ok: false, message: "missing_live_credentials" };
  }
  const version = waGraphVersion();
  // The register PIN becomes the number's two-step verification PIN. Never use a
  // guessable default: require an explicit 6-digit value from the environment.
  const pin = (process.env.WHATSAPP_CLOUD_REGISTER_PIN || "").trim();
  if (!/^\d{6}$/.test(pin)) {
    return { ok: false, message: "register_pin_not_configured" };
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${creds.phone_number_id}/register`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messaging_product: "whatsapp", pin }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const json = (await res.json()) as {
      success?: boolean;
      error?: { message?: string; code?: number; error_subcode?: number };
    };
    if (!res.ok) {
      const msg = json.error?.message || `HTTP ${res.status}`;
      // Already registered / no-op style errors — treat as ok for send retry.
      if (
        /already registered/i.test(msg) ||
        json.error?.code === 100 ||
        json.error?.error_subcode === 33
      ) {
        return { ok: true, message: msg, already_registered: true };
      }
      return { ok: false, message: msg };
    }
    return { ok: true, message: json.success === false ? "register_uncertain" : "registered" };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "register_failed",
    };
  }
}

/**
 * Live-certification helper: ensure Cloud number is registered, then send an approved template.
 * Records outbound_template evidence via sendWhatsAppTemplate on success.
 */
export async function sendLiveCertificationTemplate(input: {
  accountId: string;
  toWaId: string;
  templateName?: string;
  languageCode?: string;
}): Promise<{
  ok: boolean;
  subscribe?: Awaited<ReturnType<typeof subscribeWabaWebhookApps>>;
  register?: Awaited<ReturnType<typeof registerWhatsAppCloudNumber>>;
  send: WaSendResult;
  to_wa_id: string;
  template_name: string;
  language_code: string;
}> {
  const normalized = toGraphRecipientId(input.toWaId);
  const templateName = (input.templateName || "hello_world").trim() || "hello_world";
  const languageCode = (input.languageCode || "en_US").trim() || "en_US";
  const subscribe = await subscribeWabaWebhookApps(input.accountId);
  const register = await registerWhatsAppCloudNumber(input.accountId);
  const send = await sendWhatsAppTemplate({
    accountId: input.accountId,
    toWaId: normalized,
    templateName,
    languageCode,
    bodyPreview: `Live cert: ${templateName}`,
    forceDemo: false,
  });
  // If first send hit "Account not registered", retry register once more then resend.
  if (
    !send.ok &&
    "error" in send &&
    /133010|not registered/i.test(String(send.error || ""))
  ) {
    const registerRetry = await registerWhatsAppCloudNumber(input.accountId);
    const sendRetry = await sendWhatsAppTemplate({
      accountId: input.accountId,
      toWaId: normalized,
      templateName,
      languageCode,
      bodyPreview: `Live cert: ${templateName}`,
      forceDemo: false,
    });
    return {
      ok: sendRetry.ok,
      subscribe,
      register: registerRetry,
      send: sendRetry,
      to_wa_id: normalized,
      template_name: templateName,
      language_code: languageCode,
    };
  }
  return {
    ok: send.ok,
    subscribe,
    register,
    send,
    to_wa_id: normalized,
    template_name: templateName,
    language_code: languageCode,
  };
}

/**
 * Send an approved WhatsApp message template via Graph API (`type: "template"`).
 * Demo: simulates acceptance without calling Meta.
 */
export async function sendWhatsAppTemplate(input: {
  accountId: string;
  toWaId: string;
  templateName: string;
  languageCode: string;
  components?: WaTemplateComponent[];
  /** Preview / log body only — not sent as free-form text. */
  bodyPreview?: string | null;
  forceDemo?: boolean;
  connectionId?: string | null;
  phoneNumberId?: string | null;
}): Promise<WaSendResult> {
  await ensureSeeded();
  const normalized = toGraphRecipientId(input.toWaId);
  if (await isWaOptedOut(input.accountId, normalized)) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: "recipient_opted_out",
      simulated: false,
    };
  }

  const name = input.templateName.trim();
  const language = (input.languageCode || "en").trim() || "en";
  if (!name) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: "template_name_required",
      simulated: false,
    };
  }

  const { resolveWaSendContext } = await import("@/lib/whatsapp/gateway");
  const ctx = await resolveWaSendContext({
    accountId: input.accountId,
    connectionId: input.connectionId,
    phoneNumberId: input.phoneNumberId,
  });
  if (!input.forceDemo && ctx.gate.mode === "live") {
    const blocked = rejectLiveAdminBlock(ctx.gate);
    if (blocked) return blocked;
    if (ctx.blockReason === "disconnected" || ctx.blockReason === "connection_missing") {
      return {
        ok: false,
        mode: "live",
        delivery_status: "failed",
        error: ctx.blockReason,
        simulated: false,
      };
    }
  }
  const live =
    !input.forceDemo &&
    ctx.liveOutboundAllowed &&
    Boolean(ctx.accessToken && ctx.phoneNumberId);

  if (!live) {
    await sql(
      `insert into automation_execution_logs (account_id, status, detail, channel, message_preview)
       values ($1,'simulated',$2,'whatsapp',$3)`,
      [
        input.accountId,
        `DEMO WhatsApp template ${name}/${language} queued for ${normalized} (not delivered to Meta)`,
        (input.bodyPreview || name).slice(0, 180),
      ],
    );
    return {
      ok: true,
      mode: "demo",
      delivery_status: "demo_simulated",
      provider_message_id: null,
      simulated: true,
    };
  }

  const version = waGraphVersion();
  const templatePayload: Record<string, unknown> = {
    name,
    language: { code: language },
  };
  if (input.components?.length) {
    templatePayload.components = input.components;
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${ctx.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: normalized,
          type: "template",
          template: templatePayload,
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const json = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return failLiveSendFromGraph({
        accountId: input.accountId,
        status: res.status,
        message: json.error?.message || `HTTP ${res.status}`,
      });
    }
    const providerMessageId = json.messages?.[0]?.id ?? null;
    try {
      const { recordCertificationEvidence } = await import(
        "@/lib/whatsapp/certification-evidence"
      );
      await recordCertificationEvidence({
        accountId: input.accountId,
        wabaId: ctx.wabaId,
        phoneNumberId: ctx.phoneNumberId,
        eventType: "outbound_template",
        source: "meta_graph",
        status: "sent",
        providerMessageId,
        claimLive: true,
        simulated: false,
        forceDemo: false,
        detail: {
          template_name: name,
          language,
          connection_id: ctx.connectionId,
        },
        recordedBy: "cloud_api",
      });
    } catch {
      // Evidence ledger must not break send path
    }
    return {
      ok: true,
      mode: "live",
      delivery_status: "sent",
      provider_message_id: providerMessageId,
      simulated: false,
    };
  } catch (e) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: e instanceof Error ? e.message : "template_send_failed",
      simulated: false,
    };
  }
}

function parseDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  try {
    return { mime: match[1]!.toLowerCase(), buffer: Buffer.from(match[2]!, "base64") };
  } catch {
    return null;
  }
}

/**
 * Send an image or PDF document via WhatsApp Cloud API.
 * Demo: records demo_simulated. Live: uploads media then sends image/document.
 */
export async function sendWhatsAppMedia(input: {
  accountId: string;
  toWaId: string;
  attachmentUrl: string;
  attachmentType?: string | null;
  caption?: string | null;
  fileName?: string | null;
  forceDemo?: boolean;
  connectionId?: string | null;
  phoneNumberId?: string | null;
}): Promise<WaSendResult> {
  await ensureSeeded();
  const normalized = toGraphRecipientId(input.toWaId);
  if (await isWaOptedOut(input.accountId, normalized)) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: "recipient_opted_out",
      simulated: false,
    };
  }

  const { resolveWaSendContext } = await import("@/lib/whatsapp/gateway");
  const ctx = await resolveWaSendContext({
    accountId: input.accountId,
    connectionId: input.connectionId,
    phoneNumberId: input.phoneNumberId,
  });
  if (!input.forceDemo && ctx.gate.mode === "live") {
    const blocked = rejectLiveAdminBlock(ctx.gate);
    if (blocked) return blocked;
    if (ctx.blockReason === "disconnected" || ctx.blockReason === "connection_missing") {
      return {
        ok: false,
        mode: "live",
        delivery_status: "failed",
        error: ctx.blockReason,
        simulated: false,
      };
    }
  }
  const live =
    !input.forceDemo &&
    ctx.liveOutboundAllowed &&
    Boolean(ctx.accessToken && ctx.phoneNumberId);

  const mime =
    (input.attachmentType || "").toLowerCase() ||
    parseDataUrl(input.attachmentUrl)?.mime ||
    "application/octet-stream";
  const isImage = mime.startsWith("image/");
  const kind = isImage ? "image" : "document";
  const preview = (input.caption || input.fileName || kind).slice(0, 180);

  if (!live) {
    await sql(
      `insert into automation_execution_logs (account_id, status, detail, channel, message_preview)
       values ($1,'simulated',$2,'whatsapp',$3)`,
      [
        input.accountId,
        `DEMO WhatsApp ${kind} queued for ${normalized} (not delivered to Meta)`,
        preview,
      ],
    );
    return {
      ok: true,
      mode: "demo",
      delivery_status: "demo_simulated",
      provider_message_id: null,
      simulated: true,
    };
  }

  const version = waGraphVersion();
  const parsed = parseDataUrl(input.attachmentUrl);
  if (!parsed) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: "attachment_must_be_uploaded_data_url",
      simulated: false,
    };
  }

  try {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", parsed.mime);
    form.append(
      "file",
      new Blob([new Uint8Array(parsed.buffer)], { type: parsed.mime }),
      input.fileName || (isImage ? "image.jpg" : "document.pdf"),
    );

    const uploadRes = await fetch(
      `https://graph.facebook.com/${version}/${ctx.phoneNumberId}/media`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.accessToken}` },
        body: form,
        signal: AbortSignal.timeout(60_000),
      },
    );
    const uploadJson = (await uploadRes.json()) as { id?: string; error?: { message?: string } };
    if (!uploadRes.ok || !uploadJson.id) {
      return {
        ok: false,
        mode: "live",
        delivery_status: "failed",
        error: uploadJson.error?.message || `media_upload_http_${uploadRes.status}`,
        simulated: false,
      };
    }

    const payload = isImage
      ? {
          messaging_product: "whatsapp",
          to: normalized,
          type: "image",
          image: {
            id: uploadJson.id,
            ...(input.caption?.trim() ? { caption: input.caption.trim() } : {}),
          },
        }
      : {
          messaging_product: "whatsapp",
          to: normalized,
          type: "document",
          document: {
            id: uploadJson.id,
            filename: input.fileName || "document.pdf",
            ...(input.caption?.trim() ? { caption: input.caption.trim() } : {}),
          },
        };

    const res = await fetch(
      `https://graph.facebook.com/${version}/${ctx.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const json = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        mode: "live",
        delivery_status: "failed",
        error: json.error?.message || `HTTP ${res.status}`,
        simulated: false,
      };
    }
    return {
      ok: true,
      mode: "live",
      delivery_status: "sent",
      provider_message_id: json.messages?.[0]?.id ?? null,
      simulated: false,
    };
  } catch (e) {
    return {
      ok: false,
      mode: "live",
      delivery_status: "failed",
      error: e instanceof Error ? e.message : "send_failed",
      simulated: false,
    };
  }
}

export function verifyMetaWebhookChallenge(input: {
  mode: string | null;
  verifyToken: string | null;
  challenge: string | null;
  expectedToken: string | null;
}) {
  if (input.mode !== "subscribe") return null;
  if (!input.verifyToken || !input.challenge || !input.expectedToken) return null;
  if (input.verifyToken !== input.expectedToken) return null;
  return input.challenge;
}
