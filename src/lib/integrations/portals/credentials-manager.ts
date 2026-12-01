import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { credentialsHint, decryptPortalCredentials, encryptPortalCredentials } from "./crypto";
import { requiredCredentialsForPortal } from "./capability-registry";
import { safeLogMeta } from "./pii";
import type { PortalCode } from "./types";
import { isPortalCode } from "./types";

export const CREDENTIAL_FIELD_DEFS = [
  { key: "api_key", label: "API key", secret: true },
  { key: "client_id", label: "Client ID", secret: false },
  { key: "client_secret", label: "Client secret", secret: true },
  { key: "account_id", label: "Partner account ID", secret: false },
  { key: "account_label", label: "Account label", secret: false },
  { key: "email", label: "Partner login email", secret: false },
  { key: "webhook_secret", label: "Webhook secret", secret: true },
  { key: "feed_username", label: "Feed username", secret: false },
  { key: "feed_password", label: "Feed password", secret: true },
  { key: "access_token", label: "Access token", secret: true },
  { key: "refresh_token", label: "Refresh token", secret: true },
] as const;

async function writeAudit(
  accountId: string,
  action: string,
  portalCode: string,
  detail: Record<string, unknown>,
  actorUserId?: string | null,
) {
  await sql(
    `insert into portal_audit_logs (account_id, actor_user_id, action, entity_type, entity_id, detail)
     values ($1,$2,$3,'portal_credentials',$4,$5::jsonb)`,
    [accountId, actorUserId ?? null, action, portalCode, JSON.stringify(safeLogMeta(detail))],
  );
}

/** Public view of credential state — never includes secret values. */
export async function getCredentialStatus(accountId: string, portalCode: PortalCode) {
  await ensureSeeded();
  const row = await sqlOne<{
    credentials_encrypted: string | null;
    credentials_hint: string | null;
    token_expires_at: string | null;
    connection_status: string;
    mode: string;
    last_connection_test_at: string | null;
    last_connection_test_ok: boolean | null;
    webhook_url: string | null;
  }>(
    `select credentials_encrypted, credentials_hint, token_expires_at, connection_status, mode,
            last_connection_test_at, last_connection_test_ok, webhook_url
     from portal_accounts where account_id=$1 and portal_code=$2`,
    [accountId, portalCode],
  );

  const decrypted = decryptPortalCredentials(row?.credentials_encrypted);
  const configuredKeys = decrypted ? Object.keys(decrypted).filter((k) => decrypted[k]) : [];
  const required = requiredCredentialsForPortal(portalCode);
  const missing = required.filter((k) => !configuredKeys.includes(k));

  return {
    portal_code: portalCode,
    has_credentials: Boolean(decrypted && configuredKeys.length),
    credentials_hint: row?.credentials_hint ?? null,
    configured_fields: configuredKeys,
    missing_recommended_fields: missing,
    token_expires_at: row?.token_expires_at ?? null,
    token_expiring_soon: row?.token_expires_at
      ? new Date(row.token_expires_at).getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000
      : false,
    connection_status: row?.connection_status ?? "not_connected",
    mode: row?.mode ?? "demo",
    last_connection_test_at: row?.last_connection_test_at ?? null,
    last_connection_test_ok: row?.last_connection_test_ok ?? null,
    webhook_url: row?.webhook_url ?? null,
    // Explicit: secrets never returned
    secrets: null,
  };
}

export async function savePortalCredentials(input: {
  accountId: string;
  portalCode: PortalCode;
  credentials: Record<string, string>;
  tokenExpiresAt?: string | null;
  webhookUrl?: string | null;
  actorUserId?: string | null;
  rotate?: boolean;
}) {
  await ensureSeeded();
  if (!isPortalCode(input.portalCode)) return { ok: false as const, error: "invalid_portal" };

  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.credentials)) {
    const val = String(v ?? "").trim();
    if (!val) continue;
    cleaned[k] = val;
  }

  let merged = cleaned;
  if (input.rotate) {
    const existing = await sqlOne<{ credentials_encrypted: string | null }>(
      `select credentials_encrypted from portal_accounts where account_id=$1 and portal_code=$2`,
      [input.accountId, input.portalCode],
    );
    const prev = decryptPortalCredentials(existing?.credentials_encrypted) || {};
    merged = { ...prev, ...cleaned };
  }

  if (Object.keys(merged).length === 0) {
    return { ok: false as const, error: "empty_credentials" };
  }

  const encrypted = encryptPortalCredentials(merged);
  const hint = credentialsHint(merged);

  await sql(
    `update portal_accounts set
       credentials_encrypted=$3,
       credentials_hint=$4,
       token_expires_at=coalesce($5::timestamptz, token_expires_at),
       webhook_url=coalesce($6, webhook_url),
       connection_status=case
         when connection_status in ('connected','partially_connected','testing') then connection_status
         else 'awaiting_credentials'
       end,
       mode='live',
       updated_at=now()
     where account_id=$1 and portal_code=$2`,
    [
      input.accountId,
      input.portalCode,
      encrypted,
      hint,
      input.tokenExpiresAt ?? null,
      input.webhookUrl ?? null,
    ],
  );

  await writeAudit(
    input.accountId,
    input.rotate ? "portal.credentials.rotate" : "portal.credentials.save",
    input.portalCode,
    {
      fields: Object.keys(merged),
      hint,
      token_expires_at: input.tokenExpiresAt ?? null,
    },
    input.actorUserId,
  );

  return { ok: true as const, status: await getCredentialStatus(input.accountId, input.portalCode) };
}

/**
 * Connection test — never claims live API success without real partner endpoint + auth.
 * Demo / placeholder adapters return explicit non-production results.
 */
export async function testPortalConnection(input: {
  accountId: string;
  portalCode: PortalCode;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  const status = await getCredentialStatus(input.accountId, input.portalCode);

  // Without official API docs/credentials verification we cannot pass a live test.
  const result = {
    ok: false as boolean,
    production_verified: false as const,
    status: "testing" as const,
    message: "",
  };

  if (!status.has_credentials) {
    result.message =
      "Credentials required. Enter authorized partner credentials, then re-test. Demo Mode remains available without credentials.";
    await sql(
      `update portal_accounts set
         connection_status='awaiting_credentials',
         last_connection_test_at=now(),
         last_connection_test_ok=false,
         last_error=$3,
         updated_at=now()
       where account_id=$1 and portal_code=$2`,
      [input.accountId, input.portalCode, result.message],
    );
  } else {
    result.message =
      "Credentials stored and encrypted. Live partner API verification is not available — official API documentation and a successful authenticated call are still required. Status set to Pending Approval / Testing, not Connected.";
    result.ok = true; // credential presence check only
    await sql(
      `update portal_accounts set
         connection_status='pending_approval',
         last_connection_test_at=now(),
         last_connection_test_ok=true,
         api_available=false,
         can_publish=false,
         last_error=null,
         production_notes=$3,
         updated_at=now()
       where account_id=$1 and portal_code=$2`,
      [input.accountId, input.portalCode, result.message],
    );
  }

  await writeAudit(
    input.accountId,
    "portal.connection_test",
    input.portalCode,
    {
      ok: result.ok,
      production_verified: false,
      message: result.message,
    },
    input.actorUserId,
  );

  await sql(
    `insert into portal_sync_logs
      (account_id, portal_code, action, status, request_meta, response_meta, error_message)
     values ($1,$2,'connection_test',$3,'{}'::jsonb,$4::jsonb,$5)`,
    [
      input.accountId,
      input.portalCode,
      result.ok ? "pending" : "failed",
      JSON.stringify(safeLogMeta({ ...result })),
      result.ok ? null : result.message,
    ],
  );

  return result;
}

export async function clearPortalCredentials(input: {
  accountId: string;
  portalCode: PortalCode;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  await sql(
    `update portal_accounts set
       credentials_encrypted=null,
       credentials_hint=null,
       token_expires_at=null,
       webhook_url=null,
       connection_status='not_connected',
       mode='demo',
       api_available=false,
       can_publish=false,
       can_sync_leads=false,
       last_connection_test_at=null,
       last_connection_test_ok=null,
       updated_at=now()
     where account_id=$1 and portal_code=$2`,
    [input.accountId, input.portalCode],
  );
  await writeAudit(input.accountId, "portal.credentials.clear", input.portalCode, {}, input.actorUserId);
  return { ok: true as const };
}
