import { DEFAULT_WA_GRAPH_VERSION } from "@/lib/whatsapp/graph-version";
/**
 * Sambhaal central Meta platform config (Super Admin).
 *
 * Configuration precedence (deterministic):
 * - Production-like runtimes prefer environment over DB when the env value is set,
 *   so a stale encrypted DB secret cannot silently shadow a known-good env secret.
 * - Production-like = NODE_ENV=production OR VERCEL_ENV=production OR
 *   COMMUNICATIONS_PROVIDER_MODE=live OR WHATSAPP_META_CONFIG_PRECEDENCE=env_first.
 * - Non-production prefers DB when present (Super Admin UI can be tested without redeploy),
 *   else falls back to environment.
 *
 * Schema source of truth: migrations/030_wa_platform_meta_admin.sql (+ 031 suspension).
 * Runtime paths never execute schema DDL (tables come from migrations only).
 */
import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import {
  decryptPortalCredentials,
  encryptPortalCredentials,
} from "@/lib/integrations/portals/crypto";
import { sanitizeWaDiagnostic } from "@/lib/whatsapp/sanitize-diagnostics";
import { logWarn } from "@/lib/observability/logger";

export type OpsBusinessVerification =
  | "BUSINESS_VERIFICATION_PENDING"
  | "BUSINESS_VERIFIED";
export type OpsAppReview = "APP_REVIEW_PENDING" | "APP_REVIEW_COMPLETE";
export type OpsAccessVerification =
  | "ACCESS_VERIFICATION_PENDING"
  | "ACCESS_VERIFICATION_COMPLETE";

export type ComputedPlatformState =
  | "NOT_CONFIGURED"
  | "CONFIGURED"
  | "CONNECTION_ERROR"
  | "SCHEMA_MISSING"
  | "DB_UNAVAILABLE";

export type ConfigFieldSource = "db" | "env" | "none";
export type PlatformMetaDbAccess = "ok" | "schema_missing" | "unavailable";

export type PlatformMetaRuntimeConfig = {
  meta_app_id: string | null;
  meta_app_secret: string | null;
  whatsapp_app_secret: string | null;
  webhook_verify_token: string | null;
  embedded_signup_config_id: string | null;
  graph_api_version: string;
  oauth_redirect_url: string | null;
  webhook_callback_path: string;
  required_permissions: string[];
  source: {
    meta_app_id: ConfigFieldSource;
    meta_app_secret: ConfigFieldSource;
    whatsapp_app_secret: ConfigFieldSource;
    webhook_verify_token: ConfigFieldSource;
    embedded_signup_config_id: ConfigFieldSource;
  };
  db_access: PlatformMetaDbAccess;
  precedence_policy: "env_first" | "db_first";
  schema_error: string | null;
};

export class PlatformMetaSchemaError extends Error {
  readonly code = "platform_meta_schema_missing";
  constructor(message?: string) {
    super(
      message ||
        "Platform Meta tables missing. Apply migrations/030_wa_platform_meta_admin.sql (and 031_wa_admin_suspension.sql) then retry.",
    );
    this.name = "PlatformMetaSchemaError";
  }
}

function maskSecret(value: string | null | undefined, hint?: string | null): string | null {
  if (hint?.trim()) return hint.trim();
  const v = value?.trim();
  if (!v) return null;
  if (v.length <= 4) return "****";
  return `****${v.slice(-4)}`;
}

function encryptSecret(value: string): string {
  return encryptPortalCredentials({ value: value.trim() });
}

function decryptSecret(blob: string | null | undefined): string | null {
  if (!blob) return null;
  if (blob.startsWith("v1:")) {
    const data = decryptPortalCredentials(blob);
    return data?.value?.trim() || null;
  }
  return null;
}

function hintFromValue(value: string): string {
  const v = value.trim();
  if (v.length <= 4) return "****";
  return `****${v.slice(-4)}`;
}

type ConfigRow = {
  meta_app_id: string | null;
  embedded_signup_config_id: string | null;
  graph_api_version: string | null;
  oauth_redirect_url: string | null;
  webhook_callback_path: string | null;
  required_permissions: unknown;
  meta_app_secret_encrypted: string | null;
  whatsapp_app_secret_encrypted: string | null;
  webhook_verify_token_encrypted: string | null;
  meta_app_secret_hint: string | null;
  whatsapp_app_secret_hint: string | null;
  webhook_verify_token_hint: string | null;
  updated_by: string | null;
  updated_at: string;
};

type OpsRow = {
  business_verification: OpsBusinessVerification;
  app_review: OpsAppReview;
  access_verification: OpsAccessVerification;
  tech_provider_ready: boolean;
  production_enabled: boolean;
  note: string | null;
  updated_by: string | null;
  updated_at: string;
};

function isSchemaMissingError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /wa_platform_meta_|does not exist|undefined_table|relation .* does not exist|no such table/i.test(
    msg,
  );
}

/** True when production-like precedence prefers env over DB. */
export function platformMetaPrefersEnv(): boolean {
  const explicit = process.env.WHATSAPP_META_CONFIG_PRECEDENCE?.trim().toLowerCase();
  if (explicit === "env_first") return true;
  if (explicit === "db_first") return false;
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase() === "live"
  );
}

function pickField<T>(
  db: T | null,
  env: T | null,
  envFirst: boolean,
): { value: T | null; source: ConfigFieldSource } {
  if (envFirst) {
    if (env) return { value: env, source: "env" };
    if (db) return { value: db, source: "db" };
  } else {
    if (db) return { value: db, source: "db" };
    if (env) return { value: env, source: "env" };
  }
  return { value: null, source: "none" };
}

function asPermissionList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      return raw.split(/[\s,]+/).filter(Boolean);
    }
  }
  return [];
}

async function readConfigRow(): Promise<{
  row: ConfigRow | null;
  db_access: PlatformMetaDbAccess;
  schema_error: string | null;
}> {
  try {
    const row = await sqlOne<ConfigRow>(`select * from wa_platform_meta_config where id = 1`);
    return { row, db_access: "ok", schema_error: null };
  } catch (error) {
    if (isSchemaMissingError(error)) {
      return {
        row: null,
        db_access: "schema_missing",
        schema_error:
          "Apply migrations/030_wa_platform_meta_admin.sql before using platform Meta DB config.",
      };
    }
    return {
      row: null,
      db_access: "unavailable",
      schema_error: "Platform Meta database temporarily unavailable.",
    };
  }
}

async function assertWritablePlatformMetaSchema() {
  const { db_access, schema_error } = await readConfigRow();
  if (db_access === "schema_missing") {
    throw new PlatformMetaSchemaError(schema_error || undefined);
  }
  if (db_access === "unavailable") {
    throw new Error(schema_error || "platform_meta_db_unavailable");
  }
}

export async function writePlatformAudit(input: {
  actorUserId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  detail?: Record<string, unknown>;
}) {
  await ensureSeeded();
  try {
    await sql(
      `insert into wa_platform_audit_logs (actor_user_id, action, entity_type, entity_id, detail)
       values ($1,$2,$3,$4,$5::jsonb)`,
      [
        input.actorUserId ?? null,
        input.action,
        input.entityType || "platform_meta",
        input.entityId ?? null,
        JSON.stringify(input.detail || {}),
      ],
    );
  } catch (error) {
    if (isSchemaMissingError(error)) {
      throw new PlatformMetaSchemaError();
    }
    throw error;
  }
}

/**
 * Shared resolver for effective platform Meta configuration.
 * Never runs DDL. Never returns plaintext in public wrappers (this returns secrets for server use only).
 */
export async function getPlatformMetaRuntimeConfig(): Promise<PlatformMetaRuntimeConfig> {
  await ensureSeeded();
  const { row, db_access, schema_error } = await readConfigRow();
  const envFirst = platformMetaPrefersEnv();

  const dbAppId = row?.meta_app_id?.trim() || null;
  const envAppId = process.env.META_APP_ID?.trim() || null;
  const dbEs = row?.embedded_signup_config_id?.trim() || null;
  const envEs = process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim() || null;
  const dbMetaSecret = decryptSecret(row?.meta_app_secret_encrypted);
  const envMetaSecret = process.env.META_APP_SECRET?.trim() || null;
  const dbWaSecret = decryptSecret(row?.whatsapp_app_secret_encrypted);
  const envWaSecret = process.env.WHATSAPP_APP_SECRET?.trim() || null;
  const dbVerify = decryptSecret(row?.webhook_verify_token_encrypted);
  const envVerify =
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() ||
    process.env.WHATSAPP_VERIFY_TOKEN?.trim() ||
    null;

  const appId = pickField(dbAppId, envAppId, envFirst);
  const metaSecret = pickField(dbMetaSecret, envMetaSecret, envFirst);
  const waSecret = pickField(dbWaSecret, envWaSecret, envFirst);
  const verify = pickField(dbVerify, envVerify, envFirst);
  const es = pickField(dbEs, envEs, envFirst);

  const graphFromDb = row?.graph_api_version?.trim() || null;
  const graphFromEnv = process.env.WHATSAPP_GRAPH_VERSION?.trim() || null;
  const graph = pickField(graphFromDb, graphFromEnv, envFirst);

  return {
    meta_app_id: appId.value,
    meta_app_secret: metaSecret.value,
    whatsapp_app_secret: waSecret.value,
    webhook_verify_token: verify.value,
    embedded_signup_config_id: es.value,
    graph_api_version: graph.value || DEFAULT_WA_GRAPH_VERSION,
    oauth_redirect_url: row?.oauth_redirect_url?.trim() || null,
    webhook_callback_path: row?.webhook_callback_path?.trim() || "/api/webhooks/whatsapp",
    required_permissions: asPermissionList(row?.required_permissions),
    source: {
      meta_app_id: appId.source,
      meta_app_secret: metaSecret.source,
      whatsapp_app_secret: waSecret.source,
      webhook_verify_token: verify.source,
      embedded_signup_config_id: es.source,
    },
    db_access,
    precedence_policy: envFirst ? "env_first" : "db_first",
    schema_error,
  };
}

export function computePlatformConfiguredState(
  cfg: PlatformMetaRuntimeConfig,
): ComputedPlatformState {
  if (cfg.db_access === "schema_missing" && !cfg.whatsapp_app_secret && !cfg.webhook_verify_token) {
    return "SCHEMA_MISSING";
  }
  if (cfg.db_access === "unavailable" && !cfg.whatsapp_app_secret && !cfg.webhook_verify_token) {
    return "DB_UNAVAILABLE";
  }
  const hasCore = Boolean(cfg.whatsapp_app_secret) && Boolean(cfg.webhook_verify_token);
  if (!hasCore) return "NOT_CONFIGURED";
  return "CONFIGURED";
}

export async function getPlatformMetaOpsStatus() {
  await ensureSeeded();
  try {
    const row = await sqlOne<OpsRow>(`select * from wa_platform_meta_ops_status where id = 1`);
    return {
      business_verification:
        row?.business_verification || ("BUSINESS_VERIFICATION_PENDING" as const),
      app_review: row?.app_review || ("APP_REVIEW_PENDING" as const),
      access_verification:
        row?.access_verification || ("ACCESS_VERIFICATION_PENDING" as const),
      tech_provider_ready: Boolean(row?.tech_provider_ready),
      production_enabled: Boolean(row?.production_enabled),
      note: row?.note ?? null,
      updated_at: row?.updated_at ?? null,
      updated_by: row?.updated_by ?? null,
      db_access: "ok" as PlatformMetaDbAccess,
    };
  } catch (error) {
    if (isSchemaMissingError(error)) {
      return {
        business_verification: "BUSINESS_VERIFICATION_PENDING" as const,
        app_review: "APP_REVIEW_PENDING" as const,
        access_verification: "ACCESS_VERIFICATION_PENDING" as const,
        tech_provider_ready: false,
        production_enabled: false,
        note: null,
        updated_at: null,
        updated_by: null,
        db_access: "schema_missing" as PlatformMetaDbAccess,
      };
    }
    return {
      business_verification: "BUSINESS_VERIFICATION_PENDING" as const,
      app_review: "APP_REVIEW_PENDING" as const,
      access_verification: "ACCESS_VERIFICATION_PENDING" as const,
      tech_provider_ready: false,
      production_enabled: false,
      note: null,
      updated_at: null,
      updated_by: null,
      db_access: "unavailable" as PlatformMetaDbAccess,
    };
  }
}

export async function getPlatformMetaPublicConfig() {
  await ensureSeeded();
  const { row } = await readConfigRow();
  const runtime = await getPlatformMetaRuntimeConfig();
  const ops = await getPlatformMetaOpsStatus();
  const origin =
    process.env.APP_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";

  return {
    computed_state: computePlatformConfiguredState(runtime),
    embedded_signup_ready: Boolean(
      runtime.meta_app_id && runtime.meta_app_secret && runtime.embedded_signup_config_id,
    ),
    meta_app_id: runtime.meta_app_id,
    embedded_signup_config_id: runtime.embedded_signup_config_id,
    graph_api_version: runtime.graph_api_version,
    oauth_redirect_url: runtime.oauth_redirect_url,
    webhook_callback_path: runtime.webhook_callback_path,
    webhook_callback_url: origin
      ? `${origin.replace(/\/$/, "")}${runtime.webhook_callback_path}`
      : runtime.webhook_callback_path,
    required_permissions: runtime.required_permissions,
    secrets: {
      meta_app_secret: {
        configured: Boolean(runtime.meta_app_secret),
        hint:
          maskSecret(null, row?.meta_app_secret_hint) ||
          (runtime.meta_app_secret ? hintFromValue(runtime.meta_app_secret) : null),
        source: runtime.source.meta_app_secret,
      },
      whatsapp_app_secret: {
        configured: Boolean(runtime.whatsapp_app_secret),
        hint:
          maskSecret(null, row?.whatsapp_app_secret_hint) ||
          (runtime.whatsapp_app_secret ? hintFromValue(runtime.whatsapp_app_secret) : null),
        source: runtime.source.whatsapp_app_secret,
      },
      webhook_verify_token: {
        configured: Boolean(runtime.webhook_verify_token),
        hint:
          maskSecret(null, row?.webhook_verify_token_hint) ||
          (runtime.webhook_verify_token ? hintFromValue(runtime.webhook_verify_token) : null),
        source: runtime.source.webhook_verify_token,
      },
    },
    sources: runtime.source,
    precedence_policy: runtime.precedence_policy,
    db_access: runtime.db_access,
    schema_error: runtime.schema_error,
    /** Distinct readiness facets — ops flags are never Meta-verified proof. */
    readiness: {
      configuration_present: Boolean(
        runtime.whatsapp_app_secret && runtime.webhook_verify_token,
      ),
      webhook_configured: Boolean(runtime.webhook_verify_token),
      graph_api_connectivity: "not_probed" as const,
      business_verification_status: ops.business_verification,
      app_review_status: ops.app_review,
      tech_provider_access_verification_status: ops.access_verification,
      tech_provider_ready_ops_asserted: ops.tech_provider_ready,
      production_eligibility_ops_asserted: ops.production_enabled,
      ops_asserted_not_meta_proof: true,
    },
    ops_status: ops,
    ops_disclaimer:
      "Ops-asserted statuses are set by Super Admin and are not Meta API proof.",
    updated_at: row?.updated_at ?? null,
  };
}

export async function savePlatformMetaConfig(input: {
  actorUserId?: string | null;
  meta_app_id?: string | null;
  embedded_signup_config_id?: string | null;
  graph_api_version?: string | null;
  oauth_redirect_url?: string | null;
  webhook_callback_path?: string | null;
  required_permissions?: string[] | null;
  meta_app_secret?: string | null;
  whatsapp_app_secret?: string | null;
  webhook_verify_token?: string | null;
}) {
  await ensureSeeded();
  await assertWritablePlatformMetaSchema();
  const current = await sqlOne<ConfigRow>(`select * from wa_platform_meta_config where id = 1`);

  const nextAppId =
    input.meta_app_id !== undefined
      ? input.meta_app_id?.trim() || null
      : current?.meta_app_id ?? null;
  const nextEs =
    input.embedded_signup_config_id !== undefined
      ? input.embedded_signup_config_id?.trim() || null
      : current?.embedded_signup_config_id ?? null;
  const nextGraph =
    input.graph_api_version !== undefined
      ? input.graph_api_version?.trim() || null
      : current?.graph_api_version ?? null;
  const nextRedirect =
    input.oauth_redirect_url !== undefined
      ? input.oauth_redirect_url?.trim() || null
      : current?.oauth_redirect_url ?? null;
  const nextPath =
    input.webhook_callback_path !== undefined
      ? input.webhook_callback_path?.trim() || "/api/webhooks/whatsapp"
      : current?.webhook_callback_path || "/api/webhooks/whatsapp";
  const nextPerms =
    input.required_permissions !== undefined
      ? input.required_permissions || []
      : asPermissionList(current?.required_permissions);

  let metaSecretEnc = current?.meta_app_secret_encrypted ?? null;
  let metaSecretHint = current?.meta_app_secret_hint ?? null;
  if (input.meta_app_secret !== undefined && input.meta_app_secret?.trim()) {
    metaSecretEnc = encryptSecret(input.meta_app_secret);
    metaSecretHint = hintFromValue(input.meta_app_secret);
  }

  let waSecretEnc = current?.whatsapp_app_secret_encrypted ?? null;
  let waSecretHint = current?.whatsapp_app_secret_hint ?? null;
  if (input.whatsapp_app_secret !== undefined && input.whatsapp_app_secret?.trim()) {
    waSecretEnc = encryptSecret(input.whatsapp_app_secret);
    waSecretHint = hintFromValue(input.whatsapp_app_secret);
  }

  let verifyEnc = current?.webhook_verify_token_encrypted ?? null;
  let verifyHint = current?.webhook_verify_token_hint ?? null;
  if (input.webhook_verify_token !== undefined && input.webhook_verify_token?.trim()) {
    verifyEnc = encryptSecret(input.webhook_verify_token);
    verifyHint = hintFromValue(input.webhook_verify_token);
  }

  await sql(
    `update wa_platform_meta_config set
       meta_app_id = $1,
       embedded_signup_config_id = $2,
       graph_api_version = $3,
       oauth_redirect_url = $4,
       webhook_callback_path = $5,
       required_permissions = $6::jsonb,
       meta_app_secret_encrypted = $7,
       whatsapp_app_secret_encrypted = $8,
       webhook_verify_token_encrypted = $9,
       meta_app_secret_hint = $10,
       whatsapp_app_secret_hint = $11,
       webhook_verify_token_hint = $12,
       updated_by = $13,
       updated_at = now()
     where id = 1`,
    [
      nextAppId,
      nextEs,
      nextGraph,
      nextRedirect,
      nextPath,
      JSON.stringify(nextPerms),
      metaSecretEnc,
      waSecretEnc,
      verifyEnc,
      metaSecretHint,
      waSecretHint,
      verifyHint,
      input.actorUserId ?? null,
    ],
  );

  await writePlatformAudit({
    actorUserId: input.actorUserId,
    action: "platform_meta.config_save",
    detail: {
      meta_app_id_set: Boolean(nextAppId),
      embedded_signup_config_id_set: Boolean(nextEs),
      meta_app_secret_rotated: Boolean(input.meta_app_secret?.trim()),
      whatsapp_app_secret_rotated: Boolean(input.whatsapp_app_secret?.trim()),
      webhook_verify_token_rotated: Boolean(input.webhook_verify_token?.trim()),
    },
  });

  return getPlatformMetaPublicConfig();
}

export async function savePlatformMetaOpsStatus(input: {
  actorUserId?: string | null;
  business_verification?: OpsBusinessVerification;
  app_review?: OpsAppReview;
  access_verification?: OpsAccessVerification;
  tech_provider_ready?: boolean;
  production_enabled?: boolean;
  note?: string | null;
}) {
  await ensureSeeded();
  await assertWritablePlatformMetaSchema();
  const current = await getPlatformMetaOpsStatus();

  const next = {
    business_verification: input.business_verification ?? current.business_verification,
    app_review: input.app_review ?? current.app_review,
    access_verification: input.access_verification ?? current.access_verification,
    tech_provider_ready:
      input.tech_provider_ready !== undefined
        ? Boolean(input.tech_provider_ready)
        : current.tech_provider_ready,
    production_enabled:
      input.production_enabled !== undefined
        ? Boolean(input.production_enabled)
        : current.production_enabled,
    note: input.note !== undefined ? input.note : current.note,
  };

  await sql(
    `update wa_platform_meta_ops_status set
       business_verification = $1,
       app_review = $2,
       access_verification = $3,
       tech_provider_ready = $4,
       production_enabled = $5,
       note = $6,
       updated_by = $7,
       updated_at = now()
     where id = 1`,
    [
      next.business_verification,
      next.app_review,
      next.access_verification,
      next.tech_provider_ready,
      next.production_enabled,
      next.note,
      input.actorUserId ?? null,
    ],
  );

  await writePlatformAudit({
    actorUserId: input.actorUserId,
    action: "platform_meta.ops_status_assert",
    detail: {
      ...next,
      disclaimer: "ops_asserted_not_meta_api_proof",
    },
  });

  return getPlatformMetaOpsStatus();
}

export type AdminTenantWaAction =
  | "request_reauth"
  | "suspend"
  | "unsuspend"
  | "disconnect"
  | "disconnect_purge";

/**
 * Soft disconnect: sets connection_status=disconnected; keeps encrypted credentials.
 *   Inbound webhook routing by phone_number_id/WABA still works if Meta posts events.
 * Hard purge: nulls all encrypted tenant WhatsApp credential fields (token, app secret,
 *   verify token) plus phone/waba on wa_credentials; soft-disconnects account_wa.
 *   Inbound HMAC may still match platform secret; tenant-scoped verify/app-secret gone.
 */
export async function adminTenantConnectionAction(input: {
  actorUserId?: string | null;
  accountId: string;
  action: AdminTenantWaAction;
}) {
  await ensureSeeded();
  const account = await sqlOne<{ id: string; slug: string }>(
    `select id, slug from accounts where id = $1`,
    [input.accountId],
  );
  if (!account) return { ok: false as const, error: "account_not_found" };

  const { dualWriteAdminConnectionAction } = await import(
    "@/lib/whatsapp/multi-connection"
  );

  try {
    await withTransaction(async (tx) => {
      if (input.action === "request_reauth") {
        await tx.sql(
          `update account_wa set reauth_required_at = now(), updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
        await dualWriteAdminConnectionAction(
          {
            accountId: input.accountId,
            action: "request_reauth",
            actorUserId: input.actorUserId,
          },
          tx,
        );
        return;
      }

      if (input.action === "suspend") {
        await tx.sql(
          `update account_wa set
             suspended_by_admin = true,
             suspended_at = now(),
             suspended_by = $2,
             connection_status = 'error',
             last_wa_error = 'suspended_by_admin',
             updated_at = now()
           where account_id = $1`,
          [input.accountId, input.actorUserId ?? null],
        );
        await dualWriteAdminConnectionAction(
          {
            accountId: input.accountId,
            action: "suspend",
            actorUserId: input.actorUserId,
          },
          tx,
        );
        return;
      }

      if (input.action === "unsuspend") {
        await tx.sql(
          `update account_wa set
             suspended_by_admin = false,
             suspended_at = null,
             suspended_by = null,
             last_wa_error = case
               when last_wa_error = 'suspended_by_admin' then null
               else last_wa_error
             end,
             updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
        await dualWriteAdminConnectionAction(
          {
            accountId: input.accountId,
            action: "unsuspend",
            actorUserId: input.actorUserId,
          },
          tx,
        );
        return;
      }

      if (input.action === "disconnect") {
        await tx.sql(
          `update account_wa set
             connection_status = 'disconnected',
             last_wa_error = null,
             updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
        await dualWriteAdminConnectionAction(
          {
            accountId: input.accountId,
            action: "disconnect",
            actorUserId: input.actorUserId,
          },
          tx,
        );
        return;
      }

      if (input.action === "disconnect_purge") {
        await tx.sql(
          `update account_wa set
             connection_status = 'disconnected',
             phone_number_id = null,
             waba_id = null,
             display_number = null,
             last_wa_error = null,
             reauth_required_at = null,
             webhook_verify_token_hint = null,
             updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
        await tx.sql(
          `update wa_credentials set
             access_token_encrypted = null,
             token_hint = null,
             webhook_verify_token_encrypted = null,
             app_secret_encrypted = null,
             phone_number_id = null,
             waba_id = null,
             updated_at = now()
           where account_id = $1`,
          [input.accountId],
        );
        await dualWriteAdminConnectionAction(
          {
            accountId: input.accountId,
            action: "disconnect_purge",
            actorUserId: input.actorUserId,
          },
          tx,
        );
      }
    });
  } catch (e) {
    logWarn("wa.platform_meta.tenant_action_tx_failed", {
      account_id: input.accountId,
      action: input.action,
      error: e instanceof Error ? e.message : "tenant_action_tx_failed",
    });
    throw e;
  }

  if (input.action === "request_reauth") {
    await writePlatformAudit({
      actorUserId: input.actorUserId,
      action: "platform_meta.tenant_request_reauth",
      entityType: "account_wa",
      entityId: input.accountId,
      detail: { slug: account.slug },
    });
    return { ok: true as const, action: input.action };
  }

  if (input.action === "suspend") {
    await writePlatformAudit({
      actorUserId: input.actorUserId,
      action: "platform_meta.tenant_suspend",
      entityType: "account_wa",
      entityId: input.accountId,
      detail: { slug: account.slug, durable: true },
    });
    return { ok: true as const, action: input.action };
  }

  if (input.action === "unsuspend") {
    await writePlatformAudit({
      actorUserId: input.actorUserId,
      action: "platform_meta.tenant_unsuspend",
      entityType: "account_wa",
      entityId: input.accountId,
      detail: { slug: account.slug },
    });
    return { ok: true as const, action: input.action };
  }

  if (input.action === "disconnect") {
    await writePlatformAudit({
      actorUserId: input.actorUserId,
      action: "platform_meta.tenant_disconnect",
      entityType: "account_wa",
      entityId: input.accountId,
      detail: {
        slug: account.slug,
        soft: true,
        credentials_retained: true,
        inbound_routing:
          "Inbound webhooks still resolve by phone_number_id/WABA; outbound disabled until reconnect/test.",
      },
    });
    return { ok: true as const, action: input.action };
  }

  if (input.action === "disconnect_purge") {
    await writePlatformAudit({
      actorUserId: input.actorUserId,
      action: "platform_meta.tenant_disconnect_purge",
      entityType: "account_wa",
      entityId: input.accountId,
      detail: {
        slug: account.slug,
        purged_fields: [
          "access_token_encrypted",
          "webhook_verify_token_encrypted",
          "app_secret_encrypted",
          "phone_number_id",
          "waba_id",
        ],
        inbound_routing:
          "Tenant phone/WABA cleared — inbound events for this tenant will not resolve until re-onboarding. Platform HMAC still applies.",
      },
    });
    return { ok: true as const, action: input.action };
  }

  return { ok: false as const, error: "unknown_action" };
}

export function maskMetaId(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  if (v.length <= 6) return "****";
  return `${v.slice(0, 2)}…${v.slice(-4)}`;
}

export async function listRecentPlatformAudits(limit = 20) {
  await ensureSeeded();
  try {
    return sql<{
      id: string;
      actor_user_id: string | null;
      action: string;
      entity_id: string | null;
      detail: Record<string, unknown>;
      created_at: string;
    }>(
      `select id, actor_user_id, action, entity_id, detail, created_at
       from wa_platform_audit_logs
       order by created_at desc
       limit $1`,
      [Math.min(100, Math.max(1, limit))],
    ).then((rows) =>
      rows.map((r) => ({
        ...r,
        detail:
          r.detail && typeof r.detail === "object"
            ? (r.detail as Record<string, unknown>)
            : {},
        action: sanitizeWaDiagnostic(r.action) || r.action,
      })),
    );
  } catch (error) {
    if (isSchemaMissingError(error)) return [];
    throw error;
  }
}
