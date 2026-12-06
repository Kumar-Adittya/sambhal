/**
 * Phase 4 multi-connection dual-write helpers.
 * Legacy account_wa / wa_credentials remain the read path until Phase 5.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { safeLogMeta } from "@/lib/integrations/portals/pii";

export async function multiConnectionSchemaReady(): Promise<boolean> {
  await ensureSeeded();
  try {
    await sqlOne(`select 1 from wa_connections limit 1`);
    return true;
  } catch {
    return false;
  }
}

export async function getDefaultWaConnectionId(
  accountId: string,
): Promise<string | null> {
  const row = await sqlOne<{ id: string }>(
    `select id from wa_connections
     where account_id = $1 and is_default = true
     limit 1`,
    [accountId],
  );
  return row?.id ?? null;
}

async function writeConnectionAudit(input: {
  accountId: string;
  connectionId?: string | null;
  actorUserId?: string | null;
  action: string;
  detail?: Record<string, unknown>;
}) {
  try {
    await sql(
      `insert into wa_connection_audit_events
         (account_id, connection_id, actor_user_id, action, detail)
       values ($1,$2,$3,$4,$5::jsonb)`,
      [
        input.accountId,
        input.connectionId ?? null,
        input.actorUserId ?? null,
        input.action,
        JSON.stringify(safeLogMeta(input.detail || {})),
      ],
    );
  } catch {
    /* audit must not break dual-write */
  }
}

async function ensureDefaultConnectionRow(input: {
  accountId: string;
  wabaId?: string | null;
  mode?: "demo" | "live";
  connectionStatus?: string;
  connectionMethod?: "manual" | "embedded_signup";
  tokenExpiresAt?: string | null;
}): Promise<string | null> {
  const existing = await getDefaultWaConnectionId(input.accountId);
  if (existing) return existing;
  const created = await sqlOne<{ id: string }>(
    `insert into wa_connections
       (account_id, waba_id, connection_method, connection_status, mode, is_default,
        token_expires_at, created_at, updated_at)
     values ($1,$2,$3,$4,$5,true,$6::timestamptz,now(),now())
     returning id`,
    [
      input.accountId,
      input.wabaId ?? null,
      input.connectionMethod || "manual",
      input.connectionStatus || "pending",
      input.mode || "live",
      input.tokenExpiresAt ?? null,
    ],
  );
  return created?.id ?? null;
}

/**
 * Ensure a default connection exists and mirror legacy credential/config fields.
 * Non-clobber: encrypted fields only replaced when explicitly provided (including null on purge).
 */
export async function dualWriteDefaultConnection(input: {
  accountId: string;
  wabaId?: string | null;
  phoneNumberId?: string | null;
  displayNumber?: string | null;
  mode?: "demo" | "live";
  connectionStatus?: string;
  connectionMethod?: "manual" | "embedded_signup";
  tokenExpiresAt?: string | null;
  accessTokenEncrypted?: string | null;
  tokenHint?: string | null;
  webhookVerifyTokenEncrypted?: string | null;
  appSecretEncrypted?: string | null;
  writeCredentials?: boolean;
  purgeCredentials?: boolean;
  clearPhoneAndWaba?: boolean;
  suspendedByAdmin?: boolean;
  suspendedAt?: string | null;
  suspendedBy?: string | null;
  clearReauth?: boolean;
  setReauthNow?: boolean;
  clearLastWaError?: boolean;
  lastWaError?: string | null;
  actorUserId?: string | null;
  auditAction?: string;
}) {
  if (!(await multiConnectionSchemaReady())) return null;

  const connectionId = await ensureDefaultConnectionRow({
    accountId: input.accountId,
    wabaId: input.clearPhoneAndWaba ? null : input.wabaId,
    mode: input.mode,
    connectionStatus: input.connectionStatus,
    connectionMethod: input.connectionMethod,
    tokenExpiresAt: input.tokenExpiresAt,
  });
  if (!connectionId) return null;

  const mode = input.mode || "live";
  const phoneId = input.clearPhoneAndWaba
    ? null
    : input.phoneNumberId?.trim() || null;
  const wabaId = input.clearPhoneAndWaba ? null : input.wabaId?.trim() || null;
  const liveRouting = Boolean(mode === "live" && phoneId && phoneId.length > 0);

  // Core connection fields
  await sql(
    `update wa_connections set
       waba_id = case when $2::boolean then null else coalesce($3, waba_id) end,
       connection_status = coalesce($4, connection_status),
       mode = coalesce($5, mode),
       connection_method = coalesce($6, connection_method),
       token_expires_at = coalesce($7::timestamptz, token_expires_at),
       updated_at = now()
     where id = $1 and account_id = $8`,
    [
      connectionId,
      Boolean(input.clearPhoneAndWaba),
      wabaId,
      input.connectionStatus ?? null,
      input.mode ?? null,
      input.connectionMethod ?? null,
      input.tokenExpiresAt ?? null,
      input.accountId,
    ],
  );

  if (input.suspendedByAdmin === true) {
    await sql(
      `update wa_connections set
         suspended_by_admin = true,
         suspended_at = coalesce($3::timestamptz, now()),
         suspended_by = $4,
         updated_at = now()
       where id = $1 and account_id = $2`,
      [
        connectionId,
        input.accountId,
        input.suspendedAt ?? null,
        input.suspendedBy ?? null,
      ],
    );
  } else if (input.suspendedByAdmin === false) {
    await sql(
      `update wa_connections set
         suspended_by_admin = false,
         suspended_at = null,
         suspended_by = null,
         updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  }

  if (input.clearReauth) {
    await sql(
      `update wa_connections set reauth_required_at = null, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (input.setReauthNow) {
    await sql(
      `update wa_connections set reauth_required_at = now(), updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  }

  if (input.clearLastWaError) {
    await sql(
      `update wa_connections set last_wa_error = null, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (input.lastWaError !== undefined && input.lastWaError !== null) {
    await sql(
      `update wa_connections set last_wa_error = $3, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId, input.lastWaError],
    );
  }

  if (input.clearPhoneAndWaba) {
    await sql(
      `delete from wa_phone_numbers
       where connection_id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (phoneId) {
    const existingDefault = await sqlOne<{ id: string; phone_number_id: string }>(
      `select id, phone_number_id from wa_phone_numbers
       where connection_id = $1 and is_default = true limit 1`,
      [connectionId],
    );
    if (existingDefault && existingDefault.phone_number_id !== phoneId) {
      await sql(
        `update wa_phone_numbers set is_default = false, live_routing = false, updated_at = now()
         where id = $1`,
        [existingDefault.id],
      );
    }

    const phoneStatus =
      input.connectionStatus === "connected"
        ? "active"
        : input.connectionStatus === "error"
          ? "error"
          : input.connectionStatus === "disconnected"
            ? "disconnected"
            : "pending";

    await sql(
      `insert into wa_phone_numbers
         (account_id, connection_id, phone_number_id, display_number,
          is_default, live_routing, status, updated_at)
       values ($1,$2,$3,$4,true,$5,$6,now())
       on conflict (connection_id, phone_number_id) do update set
         display_number = coalesce(excluded.display_number, wa_phone_numbers.display_number),
         is_default = true,
         live_routing = excluded.live_routing,
         status = excluded.status,
         updated_at = now()`,
      [
        input.accountId,
        connectionId,
        phoneId,
        input.displayNumber ?? null,
        liveRouting,
        phoneStatus,
      ],
    );

    await sql(
      `update wa_phone_numbers set live_routing = false, updated_at = now()
       where connection_id = $1 and phone_number_id <> $2 and live_routing = true`,
      [connectionId, phoneId],
    );
  }

  if (input.purgeCredentials) {
    await sql(
      `insert into wa_connection_credentials
         (connection_id, account_id, access_token_encrypted, token_hint,
          webhook_verify_token_encrypted, app_secret_encrypted, updated_at)
       values ($1,$2,null,null,null,null,now())
       on conflict (connection_id) do update set
         access_token_encrypted = null,
         token_hint = null,
         webhook_verify_token_encrypted = null,
         app_secret_encrypted = null,
         updated_at = now()`,
      [connectionId, input.accountId],
    );
  } else if (input.writeCredentials) {
    const existing = await sqlOne<{
      access_token_encrypted: string | null;
      token_hint: string | null;
      webhook_verify_token_encrypted: string | null;
      app_secret_encrypted: string | null;
    }>(
      `select access_token_encrypted, token_hint, webhook_verify_token_encrypted, app_secret_encrypted
       from wa_connection_credentials where connection_id = $1`,
      [connectionId],
    );

    const accessEnc =
      input.accessTokenEncrypted !== undefined
        ? input.accessTokenEncrypted
        : (existing?.access_token_encrypted ?? null);
    const hint =
      input.tokenHint !== undefined ? input.tokenHint : (existing?.token_hint ?? null);
    const verifyEnc =
      input.webhookVerifyTokenEncrypted !== undefined
        ? input.webhookVerifyTokenEncrypted
        : (existing?.webhook_verify_token_encrypted ?? null);
    const appEnc =
      input.appSecretEncrypted !== undefined
        ? input.appSecretEncrypted
        : (existing?.app_secret_encrypted ?? null);

    await sql(
      `insert into wa_connection_credentials
         (connection_id, account_id, access_token_encrypted, token_hint,
          webhook_verify_token_encrypted, app_secret_encrypted, updated_at)
       values ($1,$2,$3,$4,$5,$6,now())
       on conflict (connection_id) do update set
         access_token_encrypted = excluded.access_token_encrypted,
         token_hint = excluded.token_hint,
         webhook_verify_token_encrypted = excluded.webhook_verify_token_encrypted,
         app_secret_encrypted = excluded.app_secret_encrypted,
         updated_at = now()`,
      [connectionId, input.accountId, accessEnc, hint, verifyEnc, appEnc],
    );
  }

  if (input.auditAction) {
    await writeConnectionAudit({
      accountId: input.accountId,
      connectionId,
      actorUserId: input.actorUserId,
      action: input.auditAction,
      detail: {
        phone_number_id: phoneId,
        waba_id: wabaId,
        mode,
        purged: Boolean(input.purgeCredentials),
      },
    });
  }

  return connectionId;
}

/** Mirror admin lifecycle onto the default connection (Phase 4 dual-write). */
export async function dualWriteAdminConnectionAction(input: {
  accountId: string;
  action:
    | "request_reauth"
    | "suspend"
    | "unsuspend"
    | "disconnect"
    | "disconnect_purge";
  actorUserId?: string | null;
}) {
  if (!(await multiConnectionSchemaReady())) return;

  if (input.action === "request_reauth") {
    await dualWriteDefaultConnection({
      accountId: input.accountId,
      setReauthNow: true,
      actorUserId: input.actorUserId,
      auditAction: "connection.request_reauth",
    });
    return;
  }

  if (input.action === "suspend") {
    await dualWriteDefaultConnection({
      accountId: input.accountId,
      connectionStatus: "error",
      suspendedByAdmin: true,
      suspendedAt: new Date().toISOString(),
      suspendedBy: input.actorUserId ?? null,
      lastWaError: "suspended_by_admin",
      actorUserId: input.actorUserId,
      auditAction: "connection.suspend",
    });
    return;
  }

  if (input.action === "unsuspend") {
    await dualWriteDefaultConnection({
      accountId: input.accountId,
      suspendedByAdmin: false,
      clearLastWaError: true,
      actorUserId: input.actorUserId,
      auditAction: "connection.unsuspend",
    });
    return;
  }

  if (input.action === "disconnect") {
    await dualWriteDefaultConnection({
      accountId: input.accountId,
      connectionStatus: "disconnected",
      clearLastWaError: true,
      actorUserId: input.actorUserId,
      auditAction: "connection.disconnect",
    });
    const connectionId = await getDefaultWaConnectionId(input.accountId);
    if (connectionId) {
      await sql(
        `update wa_phone_numbers set status = 'disconnected', updated_at = now()
         where connection_id = $1 and account_id = $2 and is_default = true`,
        [connectionId, input.accountId],
      );
    }
    return;
  }

  if (input.action === "disconnect_purge") {
    await dualWriteDefaultConnection({
      accountId: input.accountId,
      connectionStatus: "disconnected",
      clearPhoneAndWaba: true,
      purgeCredentials: true,
      clearReauth: true,
      clearLastWaError: true,
      actorUserId: input.actorUserId,
      auditAction: "connection.disconnect_purge",
    });
  }
}

/**
 * Re-run backfill for accounts missing a default connection (idempotent).
 */
export async function ensureWaMultiConnectionBackfill(accountId?: string) {
  if (!(await multiConnectionSchemaReady())) return { ok: false as const };

  if (accountId) {
    await sql(
      `insert into wa_connections (
         account_id, waba_id, connection_method, connection_status, mode, is_default,
         suspended_by_admin, suspended_at, suspended_by, reauth_required_at,
         last_wa_error, token_expires_at, last_connection_test_at, last_connection_test_ok,
         created_at, updated_at
       )
       select
         aw.account_id, aw.waba_id, 'manual',
         coalesce(aw.connection_status, 'disconnected'),
         coalesce(aw.mode, 'demo'), true,
         coalesce(aw.suspended_by_admin, false), aw.suspended_at, aw.suspended_by,
         aw.reauth_required_at, aw.last_wa_error, aw.token_expires_at,
         aw.last_connection_test_at, aw.last_connection_test_ok,
         coalesce(aw.created_at, now()), coalesce(aw.updated_at, now())
       from account_wa aw
       where aw.account_id = $1
         and not exists (
           select 1 from wa_connections c
           where c.account_id = aw.account_id and c.is_default = true
         )`,
      [accountId],
    );
  } else {
    await sql(
      `insert into wa_connections (
         account_id, waba_id, connection_method, connection_status, mode, is_default,
         suspended_by_admin, suspended_at, suspended_by, reauth_required_at,
         last_wa_error, token_expires_at, last_connection_test_at, last_connection_test_ok,
         created_at, updated_at
       )
       select
         aw.account_id, aw.waba_id, 'manual',
         coalesce(aw.connection_status, 'disconnected'),
         coalesce(aw.mode, 'demo'), true,
         coalesce(aw.suspended_by_admin, false), aw.suspended_at, aw.suspended_by,
         aw.reauth_required_at, aw.last_wa_error, aw.token_expires_at,
         aw.last_connection_test_at, aw.last_connection_test_ok,
         coalesce(aw.created_at, now()), coalesce(aw.updated_at, now())
       from account_wa aw
       where not exists (
         select 1 from wa_connections c
         where c.account_id = aw.account_id and c.is_default = true
       )`,
    );
  }

  return { ok: true as const };
}
