/**
 * Phase 4 / 4.1 multi-connection dual-write helpers.
 * Legacy account_wa / wa_credentials remain the read path until Phase 5.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { safeLogMeta } from "@/lib/integrations/portals/pii";
import { logWarn } from "@/lib/observability/logger";

type DbExec = {
  sql: typeof sql;
  sqlOne: typeof sqlOne;
};

const defaultDb: DbExec = { sql, sqlOne };

export async function multiConnectionSchemaReady(): Promise<boolean> {
  await ensureSeeded();
  try {
    await sqlOne(`select 1 from wa_connections limit 1`);
    return true;
  } catch (e) {
    logWarn("wa.multi_connection.schema_not_ready", {
      error: e instanceof Error ? e.message : "schema_check_failed",
    });
    return false;
  }
}

export async function getDefaultWaConnectionId(
  accountId: string,
  db: DbExec = defaultDb,
): Promise<string | null> {
  const row = await db.sqlOne<{ id: string }>(
    `select id from wa_connections
     where account_id = $1 and is_default = true
     limit 1`,
    [accountId],
  );
  return row?.id ?? null;
}

async function writeConnectionAudit(
  input: {
    accountId: string;
    connectionId?: string | null;
    actorUserId?: string | null;
    action: string;
    detail?: Record<string, unknown>;
  },
  db: DbExec = defaultDb,
) {
  try {
    await db.sql(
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
  } catch (e) {
    logWarn("wa.multi_connection.audit_failed", {
      account_id: input.accountId,
      connection_id: input.connectionId ?? null,
      action: input.action,
      error: e instanceof Error ? e.message : "audit_insert_failed",
    });
  }
}

async function ensureDefaultConnectionRow(
  input: {
    accountId: string;
    wabaId?: string | null;
    mode?: "demo" | "live";
    connectionStatus?: string;
    connectionMethod?: "manual" | "embedded_signup";
    tokenExpiresAt?: string | null;
  },
  db: DbExec = defaultDb,
): Promise<string | null> {
  const existing = await getDefaultWaConnectionId(input.accountId, db);
  if (existing) return existing;
  const created = await db.sqlOne<{ id: string }>(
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

function mapPhoneStatus(connectionStatus: string | undefined): string | null {
  if (!connectionStatus) return null;
  if (connectionStatus === "connected") return "active";
  if (connectionStatus === "error") return "error";
  if (connectionStatus === "disconnected") return "disconnected";
  return "pending";
}

/**
 * Ensure a default connection exists and mirror legacy credential/config fields.
 * Non-clobber: encrypted fields only replaced when explicitly provided (including null on purge).
 * Omit `connectionStatus` on routine credential saves to preserve existing status (Phase 4.1).
 */
export async function dualWriteDefaultConnection(
  input: {
    accountId: string;
    wabaId?: string | null;
    phoneNumberId?: string | null;
    displayNumber?: string | null;
    mode?: "demo" | "live";
    /** When omitted, existing wa_connections.connection_status is preserved. */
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
  },
  db: DbExec = defaultDb,
) {
  // Fail-closed: missing multi-connection schema must abort the surrounding transaction.
  try {
    await db.sqlOne(`select 1 from wa_connections limit 1`);
  } catch (e) {
    logWarn("wa.multi_connection.schema_not_ready", {
      account_id: input.accountId,
      error: e instanceof Error ? e.message : "schema_check_failed",
    });
    throw new Error("wa_multi_connection_schema_missing");
  }

  const connectionId = await ensureDefaultConnectionRow(
    {
      accountId: input.accountId,
      wabaId: input.clearPhoneAndWaba ? null : input.wabaId,
      mode: input.mode,
      connectionStatus: input.connectionStatus,
      connectionMethod: input.connectionMethod,
      tokenExpiresAt: input.tokenExpiresAt,
    },
    db,
  );
  if (!connectionId) {
    throw new Error("wa_multi_connection_default_missing");
  }

  const mode = input.mode || "live";
  const phoneId = input.clearPhoneAndWaba
    ? null
    : input.phoneNumberId?.trim() || null;
  const wabaId = input.clearPhoneAndWaba ? null : input.wabaId?.trim() || null;
  const liveRouting = Boolean(mode === "live" && phoneId && phoneId.length > 0);

  await db.sql(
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
    await db.sql(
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
    await db.sql(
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
    await db.sql(
      `update wa_connections set reauth_required_at = null, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (input.setReauthNow) {
    await db.sql(
      `update wa_connections set reauth_required_at = now(), updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  }

  if (input.clearLastWaError) {
    await db.sql(
      `update wa_connections set last_wa_error = null, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (input.lastWaError !== undefined && input.lastWaError !== null) {
    await db.sql(
      `update wa_connections set last_wa_error = $3, updated_at = now()
       where id = $1 and account_id = $2`,
      [connectionId, input.accountId, input.lastWaError],
    );
  }

  if (input.clearPhoneAndWaba) {
    await db.sql(
      `delete from wa_phone_numbers
       where connection_id = $1 and account_id = $2`,
      [connectionId, input.accountId],
    );
  } else if (phoneId) {
    const existingDefault = await db.sqlOne<{
      id: string;
      phone_number_id: string;
    }>(
      `select id, phone_number_id from wa_phone_numbers
       where connection_id = $1 and is_default = true limit 1`,
      [connectionId],
    );
    if (existingDefault && existingDefault.phone_number_id !== phoneId) {
      await db.sql(
        `update wa_phone_numbers set is_default = false, live_routing = false, updated_at = now()
         where id = $1`,
        [existingDefault.id],
      );
    }

    const phoneStatus = mapPhoneStatus(input.connectionStatus);

    await db.sql(
      `insert into wa_phone_numbers
         (account_id, connection_id, phone_number_id, display_number,
          is_default, live_routing, status, updated_at)
       values ($1,$2,$3,$4,true,$5,coalesce($6,'pending'),now())
       on conflict (connection_id, phone_number_id) do update set
         display_number = coalesce(excluded.display_number, wa_phone_numbers.display_number),
         is_default = true,
         live_routing = excluded.live_routing,
         status = coalesce($6, wa_phone_numbers.status),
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

    await db.sql(
      `update wa_phone_numbers set live_routing = false, updated_at = now()
       where connection_id = $1 and phone_number_id <> $2 and live_routing = true`,
      [connectionId, phoneId],
    );
  }

  if (input.purgeCredentials) {
    await db.sql(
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
    const existing = await db.sqlOne<{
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

    await db.sql(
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
    await writeConnectionAudit(
      {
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
      },
      db,
    );
  }

  return connectionId;
}

/** Mirror admin lifecycle onto the default connection (Phase 4 dual-write). */
export async function dualWriteAdminConnectionAction(
  input: {
    accountId: string;
    action:
      | "request_reauth"
      | "suspend"
      | "unsuspend"
      | "disconnect"
      | "disconnect_purge";
    actorUserId?: string | null;
  },
  db: DbExec = defaultDb,
) {
  if (input.action === "request_reauth") {
    await dualWriteDefaultConnection(
      {
        accountId: input.accountId,
        setReauthNow: true,
        actorUserId: input.actorUserId,
        auditAction: "connection.request_reauth",
      },
      db,
    );
    return;
  }

  if (input.action === "suspend") {
    await dualWriteDefaultConnection(
      {
        accountId: input.accountId,
        connectionStatus: "error",
        suspendedByAdmin: true,
        suspendedAt: new Date().toISOString(),
        suspendedBy: input.actorUserId ?? null,
        lastWaError: "suspended_by_admin",
        actorUserId: input.actorUserId,
        auditAction: "connection.suspend",
      },
      db,
    );
    return;
  }

  if (input.action === "unsuspend") {
    await dualWriteDefaultConnection(
      {
        accountId: input.accountId,
        suspendedByAdmin: false,
        clearLastWaError: true,
        actorUserId: input.actorUserId,
        auditAction: "connection.unsuspend",
      },
      db,
    );
    return;
  }

  if (input.action === "disconnect") {
    await dualWriteDefaultConnection(
      {
        accountId: input.accountId,
        connectionStatus: "disconnected",
        clearLastWaError: true,
        actorUserId: input.actorUserId,
        auditAction: "connection.disconnect",
      },
      db,
    );
    const connectionId = await getDefaultWaConnectionId(input.accountId, db);
    if (connectionId) {
      await db.sql(
        `update wa_phone_numbers set status = 'disconnected', updated_at = now()
         where connection_id = $1 and account_id = $2 and is_default = true`,
        [connectionId, input.accountId],
      );
    }
    return;
  }

  if (input.action === "disconnect_purge") {
    await dualWriteDefaultConnection(
      {
        accountId: input.accountId,
        connectionStatus: "disconnected",
        clearPhoneAndWaba: true,
        purgeCredentials: true,
        clearReauth: true,
        clearLastWaError: true,
        actorUserId: input.actorUserId,
        auditAction: "connection.disconnect_purge",
      },
      db,
    );
  }
}

/**
 * Idempotent full backfill / repair: connections, phones (incl. orphan creds), credentials.
 */
export async function ensureWaMultiConnectionBackfill(accountId?: string) {
  if (!(await multiConnectionSchemaReady())) return { ok: false as const };

  const accountFilterAw = accountId ? "and aw.account_id = $1" : "";
  const accountFilterC = accountId ? "and c.account_id = $1" : "";
  const params = accountId ? [accountId] : [];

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
     )
     ${accountFilterAw}`,
    params,
  );

  await sql(
    `insert into wa_connections (
       account_id, waba_id, connection_method, connection_status, mode, is_default,
       created_at, updated_at
     )
     select
       wc.account_id, wc.waba_id, 'manual', 'pending', 'demo', true, now(), now()
     from wa_credentials wc
     where not exists (
       select 1 from wa_connections c
       where c.account_id = wc.account_id and c.is_default = true
     )
     ${accountId ? "and wc.account_id = $1" : ""}`,
    params,
  );

  await sql(
    `insert into wa_phone_numbers (
       account_id, connection_id, phone_number_id, display_number,
       is_default, live_routing, status, created_at, updated_at
     )
     select
       c.account_id, c.id, aw.phone_number_id, aw.display_number, true,
       (coalesce(aw.mode, 'demo') = 'live'
         and aw.phone_number_id is not null
         and length(trim(aw.phone_number_id)) > 0),
       case
         when aw.connection_status = 'connected' then 'active'
         when aw.connection_status = 'error' then 'error'
         when aw.connection_status = 'disconnected' then 'disconnected'
         else 'pending'
       end,
       now(), now()
     from wa_connections c
     join account_wa aw on aw.account_id = c.account_id
     where c.is_default = true
       and aw.phone_number_id is not null
       and length(trim(aw.phone_number_id)) > 0
       and not exists (
         select 1 from wa_phone_numbers p
         where p.connection_id = c.id and p.phone_number_id = aw.phone_number_id
       )
       ${accountFilterC}`,
    params,
  );

  // Orphan / credential-sourced phones
  await sql(
    `insert into wa_phone_numbers (
       account_id, connection_id, phone_number_id, display_number,
       is_default, live_routing, status, created_at, updated_at
     )
     select
       c.account_id, c.id, wc.phone_number_id, aw.display_number, true,
       (coalesce(aw.mode, c.mode, 'demo') = 'live'
         and wc.phone_number_id is not null
         and length(trim(wc.phone_number_id)) > 0),
       case
         when coalesce(aw.connection_status, c.connection_status) = 'connected' then 'active'
         when coalesce(aw.connection_status, c.connection_status) = 'error' then 'error'
         when coalesce(aw.connection_status, c.connection_status) = 'disconnected' then 'disconnected'
         else 'pending'
       end,
       now(), now()
     from wa_connections c
     join wa_credentials wc on wc.account_id = c.account_id
     left join account_wa aw on aw.account_id = c.account_id
     where c.is_default = true
       and wc.phone_number_id is not null
       and length(trim(wc.phone_number_id)) > 0
       and not exists (
         select 1 from wa_phone_numbers p
         where p.connection_id = c.id and p.phone_number_id = wc.phone_number_id
       )
       ${accountFilterC}`,
    params,
  );

  await sql(
    `insert into wa_connection_credentials (
       connection_id, account_id,
       access_token_encrypted, token_hint,
       webhook_verify_token_encrypted, app_secret_encrypted,
       updated_at
     )
     select
       c.id, c.account_id,
       wc.access_token_encrypted, wc.token_hint,
       wc.webhook_verify_token_encrypted, wc.app_secret_encrypted,
       coalesce(wc.updated_at, now())
     from wa_connections c
     join wa_credentials wc on wc.account_id = c.account_id
     where c.is_default = true
       and not exists (
         select 1 from wa_connection_credentials cc where cc.connection_id = c.id
       )
       ${accountFilterC}`,
    params,
  );

  return { ok: true as const };
}

/**
 * Reconcile default connection from current legacy DB rows only.
 * Does not accept caller-supplied ciphertext (concurrency-safe).
 * Omits connectionStatus so routine reconcile cannot clobber lifecycle state.
 */
export async function reconcileDefaultConnectionFromLegacy(accountId: string) {
  await ensureWaMultiConnectionBackfill(accountId);
  const aw = await sqlOne<{
    phone_number_id: string | null;
    waba_id: string | null;
    display_number: string | null;
    mode: string | null;
    token_expires_at: string | null;
    updated_at: string | null;
  }>(
    `select phone_number_id, waba_id, display_number, mode, token_expires_at, updated_at
     from account_wa where account_id = $1`,
    [accountId],
  );
  const cred = await sqlOne<{
    access_token_encrypted: string | null;
    token_hint: string | null;
    webhook_verify_token_encrypted: string | null;
    app_secret_encrypted: string | null;
    phone_number_id: string | null;
    waba_id: string | null;
    updated_at: string | null;
  }>(`select * from wa_credentials where account_id = $1`, [accountId]);

  if (!aw && !cred) {
    return null;
  }

  return dualWriteDefaultConnection({
    accountId,
    wabaId: aw?.waba_id || cred?.waba_id || null,
    phoneNumberId: aw?.phone_number_id || cred?.phone_number_id || null,
    displayNumber: aw?.display_number || null,
    mode: (aw?.mode as "demo" | "live") || "demo",
    // Intentionally omit connectionStatus — preserve existing dual-write lifecycle.
    tokenExpiresAt: aw?.token_expires_at || null,
    accessTokenEncrypted: cred?.access_token_encrypted ?? null,
    tokenHint: cred?.token_hint ?? null,
    webhookVerifyTokenEncrypted: cred?.webhook_verify_token_encrypted ?? null,
    appSecretEncrypted: cred?.app_secret_encrypted ?? null,
    writeCredentials: Boolean(cred),
    auditAction: "connection.reconcile",
  });
}
