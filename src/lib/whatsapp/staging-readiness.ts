/**
 * WhatsApp staging / live infrastructure readiness.
 * Never returns secret values.
 *
 * Three separate states (do not conflate):
 * - configuration_ready: platform + tenant mandatory config present
 * - connection_verified: successful Meta Graph connection test recorded
 * - live_certified: real inbound + outbound Meta traffic evidence (never config-only)
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getWaCredentialPublicStatus, getWaCredentialsServerOnly } from "@/lib/whatsapp/cloud-api";
import { getTemplatesSyncedAt } from "@/lib/whatsapp/templates";
import { sanitizeWaDiagnostic, sanitizeMetaMessageId } from "@/lib/whatsapp/sanitize-diagnostics";
import {
  getTenantEvidenceSummary,
  listCertificationEvidence,
  multiTenantCertificationReady,
  resolveCertificationEnvironment,
  type CertificationEvidenceRow,
  type TenantEvidenceSummary,
} from "@/lib/whatsapp/certification-evidence";

export type EnvDiag = {
  name: string;
  present: boolean;
  strong: boolean;
  required_for_live: boolean;
  note: string;
  /** Effective configuration source after shared platform Meta resolver. */
  source?: "env" | "db" | "none" | "n/a";
};

export type CertificationState =
  | "NOT_READY"
  | "CONFIGURATION_READY"
  | "CONNECTION_VERIFIED"
  | "LIVE_CERTIFIED";

function present(name: string) {
  return Boolean(process.env[name]?.trim());
}

function isStrongSecret(value: string | undefined, minLen = 16) {
  const v = value?.trim() || "";
  if (v.length < minLen) return false;
  const weak = ["changeme", "placeholder", "replace-with", "your-", "example", "demo", "test123"];
  if (weak.some((w) => v.toLowerCase().includes(w))) return false;
  return true;
}

function envDiag(
  name: string,
  opts: { required_for_live: boolean; note: string; minLen?: number },
): EnvDiag {
  const raw = process.env[name];
  const isPresent = Boolean(raw?.trim());
  return {
    name,
    present: isPresent,
    strong: isPresent ? isStrongSecret(raw, opts.minLen ?? 16) : false,
    required_for_live: opts.required_for_live,
    note: opts.note,
  };
}

function highestCertification(opts: {
  configuration_ready: boolean;
  connection_verified: boolean;
  live_certified: boolean;
}): CertificationState {
  if (opts.live_certified) return "LIVE_CERTIFIED";
  if (opts.connection_verified) return "CONNECTION_VERIFIED";
  if (opts.configuration_ready) return "CONFIGURATION_READY";
  return "NOT_READY";
}

export type PlatformDiagnostics = {
  provider_mode: "mock" | "live" | "unset" | "other";
  vercel_env: string | null;
  node_env: string | null;
  checks: EnvDiag[];
  blockers: string[];
  platform_live_ready: boolean;
  /** Alias: platform configuration ready (shared resolver + env gates). */
  configuration_ready: boolean;
  demo_allowed: boolean;
  precedence_policy: "env_first" | "db_first";
  db_access: "ok" | "schema_missing" | "unavailable";
  schema_error: string | null;
  sources: {
    meta_app_id: "db" | "env" | "none";
    meta_app_secret: "db" | "env" | "none";
    whatsapp_app_secret: "db" | "env" | "none";
    webhook_verify_token: "db" | "env" | "none";
    embedded_signup_config_id: "db" | "env" | "none";
  };
  readiness: {
    configuration_present: boolean;
    webhook_configured: boolean;
    graph_api_connectivity: "not_probed";
    business_verification_status: string;
    app_review_status: string;
    tech_provider_access_verification_status: string;
    production_eligibility_ops_asserted: boolean;
    ops_asserted_not_meta_proof: true;
  };
};

/**
 * Platform-level WhatsApp / Meta diagnostics (no secret values).
 * Uses the shared getPlatformMetaRuntimeConfig resolver so health/hub/runtime agree.
 */
export async function getWhatsAppPlatformEnvDiagnostics(): Promise<PlatformDiagnostics> {
  const modeRaw = process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase() || "";
  const provider_mode =
    modeRaw === "mock" || modeRaw === "live"
      ? modeRaw
      : modeRaw
        ? "other"
        : "unset";

  const { getPlatformMetaRuntimeConfig, getPlatformMetaOpsStatus } = await import(
    "@/lib/whatsapp/platform-meta"
  );
  const runtime = await getPlatformMetaRuntimeConfig();
  const ops = await getPlatformMetaOpsStatus();

  const portalKey = envDiag("PORTAL_CREDENTIALS_KEY", {
    required_for_live: true,
    note: "Encrypts dealer WhatsApp access tokens (AES-GCM).",
    minLen: 32,
  });
  portalKey.source = "env";

  const waSecretPresent = Boolean(runtime.whatsapp_app_secret);
  const waSecretStrong = waSecretPresent
    ? isStrongSecret(runtime.whatsapp_app_secret || undefined)
    : false;
  const verifyPresent = Boolean(runtime.webhook_verify_token);
  const verifyStrong = verifyPresent
    ? isStrongSecret(runtime.webhook_verify_token || undefined)
    : false;
  const metaAppPresent = Boolean(runtime.meta_app_id);
  const metaSecretPresent = Boolean(runtime.meta_app_secret);
  const metaSecretStrong = metaSecretPresent
    ? isStrongSecret(runtime.meta_app_secret || undefined)
    : false;
  const esPresent = Boolean(runtime.embedded_signup_config_id);

  const requireSigStrong =
    process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim() === "1" ||
    process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim()?.toLowerCase() === "true";

  const checks: EnvDiag[] = [
    portalKey,
    {
      name: "WHATSAPP_APP_SECRET",
      present: waSecretPresent,
      strong: waSecretStrong,
      required_for_live: true,
      note: "Platform Meta app secret for X-Hub-Signature-256 (env or encrypted DB).",
      source: runtime.source.whatsapp_app_secret,
    },
    {
      name: "WHATSAPP_REQUIRE_SIGNATURE",
      present: present("WHATSAPP_REQUIRE_SIGNATURE"),
      strong: requireSigStrong,
      required_for_live: true,
      note: "Must be 1/true so webhook POSTs reject unsigned payloads.",
      source: "env",
    },
    {
      name: "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
      present: verifyPresent,
      strong: verifyStrong,
      required_for_live: true,
      note: "Platform webhook GET verify token (env or encrypted DB).",
      source: runtime.source.webhook_verify_token,
    },
    {
      name: "WHATSAPP_VERIFY_TOKEN",
      present: present("WHATSAPP_VERIFY_TOKEN"),
      strong: present("WHATSAPP_VERIFY_TOKEN")
        ? isStrongSecret(process.env.WHATSAPP_VERIFY_TOKEN)
        : false,
      required_for_live: false,
      note: "Optional env alias if WHATSAPP_WEBHOOK_VERIFY_TOKEN unset.",
      source: present("WHATSAPP_VERIFY_TOKEN") ? "env" : "none",
    },
    {
      name: "META_APP_ID",
      present: metaAppPresent,
      strong: metaAppPresent,
      required_for_live: false,
      note: "Required only for Embedded Signup UI.",
      source: runtime.source.meta_app_id,
    },
    {
      name: "META_APP_SECRET",
      present: metaSecretPresent,
      strong: metaSecretStrong,
      required_for_live: false,
      note: "Required only for Embedded Signup code exchange.",
      source: runtime.source.meta_app_secret,
    },
    {
      name: "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
      present: esPresent,
      strong: esPresent,
      required_for_live: false,
      note: "Meta Embedded Signup config_id (App Review often pending).",
      source: runtime.source.embedded_signup_config_id,
    },
  ];

  const blockers: string[] = [];
  if (runtime.db_access === "unavailable") {
    blockers.push(
      "platform_meta_db: unavailable — readiness not asserted from incomplete data; fix DB access.",
    );
  }
  if (runtime.db_access === "schema_missing") {
    blockers.push(
      "platform_meta_schema: missing — apply migrations/030_wa_platform_meta_admin.sql",
    );
  }
  for (const c of checks) {
    if (!c.required_for_live) continue;
    if (c.name === "WHATSAPP_REQUIRE_SIGNATURE") {
      if (!c.strong) blockers.push(`${c.name}: ${c.note}`);
      continue;
    }
    if (!c.present || !c.strong) blockers.push(`${c.name}: ${c.note}`);
  }

  const browserLeaks = [
    "NEXT_PUBLIC_WHATSAPP_APP_SECRET",
    "NEXT_PUBLIC_META_APP_SECRET",
    "NEXT_PUBLIC_WHATSAPP_ACCESS_TOKEN",
    "NEXT_PUBLIC_PORTAL_CREDENTIALS_KEY",
  ].filter((name) => present(name));
  for (const name of browserLeaks) {
    blockers.push(`${name}: must never be set (browser-exposed)`);
  }

  // DB unavailable with no env fallback secrets → not ready (already blocked).
  // Schema missing with env secrets present is allowed (env-only fallback).
  const platform_live_ready =
    blockers.length === 0 && runtime.db_access !== "unavailable";
  const demo_allowed = true;

  return {
    provider_mode,
    vercel_env: process.env.VERCEL_ENV?.trim() || null,
    node_env: process.env.NODE_ENV?.trim() || null,
    checks,
    blockers,
    platform_live_ready,
    configuration_ready: platform_live_ready,
    demo_allowed,
    precedence_policy: runtime.precedence_policy,
    db_access: runtime.db_access,
    schema_error: runtime.schema_error,
    sources: runtime.source,
    readiness: {
      configuration_present: Boolean(
        runtime.whatsapp_app_secret && runtime.webhook_verify_token,
      ),
      webhook_configured: Boolean(runtime.webhook_verify_token),
      graph_api_connectivity: "not_probed",
      business_verification_status: ops.business_verification,
      app_review_status: ops.app_review,
      tech_provider_access_verification_status: ops.access_verification,
      production_eligibility_ops_asserted: ops.production_enabled,
      ops_asserted_not_meta_proof: true,
    },
  };
}

export type TenantWaHealth = {
  account_id: string;
  slug: string;
  is_demo: boolean;
  mode: string;
  connection_status: string;
  phone_number_configured: boolean;
  phone_registration_status: "unknown" | "configured" | "verified_display" | "missing";
  waba_configured: boolean;
  access_token_configured: boolean;
  token_encryption_ok: boolean | null;
  webhook_verify_configured: boolean;
  webhook_inbound_evidence: boolean;
  meta_api_connection_status: "not_tested" | "failed" | "verified" | "demo";
  template_sync_status: "never" | "synced";
  last_connection_test_at: string | null;
  last_connection_test_ok: boolean | null;
  templates_synced_at: string | null;
  last_wa_error: string | null;
  last_inbound_at: string | null;
  last_inbound_provider_message_id_sanitized: string | null;
  last_outbound_live_at: string | null;
  last_outbound_provider_message_id_sanitized: string | null;
  last_delivery_or_read_at: string | null;
  /** Config present (IDs + token decryptable). Not Graph-proven. */
  configuration_ready: boolean;
  /** Meta API probe + webhook verify evidence (staging ledger). */
  connection_verified: boolean;
  /** Real inbound + outbound Meta traffic in evidence ledger — never config alone. */
  live_certified: boolean;
  template_certified: boolean;
  certification_state: CertificationState;
  evidence: TenantEvidenceSummary | null;
  /** @deprecated Prefer configuration_ready / connection_verified / live_certified */
  tenant_live_ready: boolean;
  /** @deprecated Prefer connection_verified && platform gates */
  overall_live_ready: boolean;
  blockers: string[];
};

/**
 * Per-tenant WhatsApp health. States stay separate.
 */
export async function getTenantWhatsAppHealth(accountId: string): Promise<TenantWaHealth> {
  await ensureSeeded();
  const platform = await getWhatsAppPlatformEnvDiagnostics();
  const empty = (blockers: string[]): TenantWaHealth => ({
    account_id: accountId,
    slug: "unknown",
    is_demo: false,
    mode: "demo",
    connection_status: "disconnected",
    phone_number_configured: false,
    phone_registration_status: "missing",
    waba_configured: false,
    access_token_configured: false,
    token_encryption_ok: null,
    webhook_verify_configured: false,
    webhook_inbound_evidence: false,
    meta_api_connection_status: "not_tested",
    template_sync_status: "never",
    last_connection_test_at: null,
    last_connection_test_ok: null,
    templates_synced_at: null,
    last_wa_error: null,
    last_inbound_at: null,
    last_inbound_provider_message_id_sanitized: null,
    last_outbound_live_at: null,
    last_outbound_provider_message_id_sanitized: null,
    last_delivery_or_read_at: null,
    configuration_ready: false,
    connection_verified: false,
    live_certified: false,
    template_certified: false,
    certification_state: "NOT_READY",
    evidence: null,
    tenant_live_ready: false,
    overall_live_ready: false,
    blockers,
  });

  const account = await sqlOne<{ id: string; slug: string; is_demo: boolean }>(
    `select id, slug, is_demo from accounts where id=$1`,
    [accountId],
  );
  if (!account) return empty(["account_not_found"]);

  const status = await getWaCredentialPublicStatus(accountId);
  const errRow = await sqlOne<{ last_wa_error: string | null; display_number: string | null }>(
    `select last_wa_error, display_number from account_wa where account_id=$1`,
    [accountId],
  );
  const templates_synced_at = await getTemplatesSyncedAt(accountId);

  let token_encryption_ok: boolean | null = null;
  if (status.configured) {
    try {
      const creds = await getWaCredentialsServerOnly(accountId);
      token_encryption_ok = Boolean(creds?.access_token?.trim());
    } catch {
      token_encryption_ok = false;
    }
  }

  const inbound = await sqlOne<{ created_at: string; provider_message_id: string | null }>(
    `select created_at, provider_message_id from conversation_messages
     where account_id=$1 and direction='inbound'
       and provider_message_id is not null
     order by created_at desc limit 1`,
    [accountId],
  );
  const outboundLive = await sqlOne<{ created_at: string; provider_message_id: string | null }>(
    `select created_at, provider_message_id from conversation_messages
     where account_id=$1 and direction='outbound'
       and delivery_status in ('sent','delivered','read')
       and provider_message_id is not null
     order by created_at desc limit 1`,
    [accountId],
  );
  const deliveryOrRead = await sqlOne<{ created_at: string }>(
    `select created_at from conversation_messages
     where account_id=$1 and direction='outbound'
       and delivery_status in ('delivered','read')
       and provider_message_id is not null
     order by created_at desc limit 1`,
    [accountId],
  );

  const mode = status.mode || "demo";
  const phoneConfigured = Boolean(status.phone_number_id);
  const wabaConfigured = Boolean(status.waba_id);
  const tokenOk = status.configured && token_encryption_ok !== false;

  const phone_registration_status: TenantWaHealth["phone_registration_status"] = !phoneConfigured
    ? "missing"
    : errRow?.display_number
      ? "verified_display"
      : "configured";

  const configuration_ready =
    mode === "live" && phoneConfigured && wabaConfigured && tokenOk && platform.configuration_ready;

  // Match the environment used when recording evidence (production host → production ledger).
  const evidenceEnv = resolveCertificationEnvironment();
  const evidence = await getTenantEvidenceSummary(accountId, evidenceEnv);

  // Operational Graph connection (helpful, not sufficient alone for Connection Verified)
  const graph_connected =
    status.connection_status === "connected" && status.last_connection_test_ok === true;

  // Connection Verified = config + Meta API (ledger probe or Graph) + webhook verify ledger
  const connection_verified =
    configuration_ready &&
    (evidence.meta_probe_ok || graph_connected) &&
    evidence.webhook_verified;

  // Live Certified: staging ledger inbound + outbound template. Never config alone.
  const live_certified =
    connection_verified && evidence.inbound_message && evidence.outbound_template;
  const template_certified = evidence.template_certified;

  const blockers: string[] = [];
  if (mode !== "live") blockers.push("mode_not_live");
  if (!phoneConfigured) blockers.push("phone_number_id_missing");
  if (!wabaConfigured) blockers.push("waba_id_missing");
  if (!status.configured) blockers.push("access_token_missing");
  if (token_encryption_ok === false) blockers.push("access_token_decrypt_failed");
  if (!platform.configuration_ready) blockers.push(...platform.blockers.map((b) => `platform:${b}`));
  if (configuration_ready && !connection_verified) {
    if (!evidence.meta_probe_ok && !graph_connected) blockers.push("meta_api_not_verified");
    if (!evidence.webhook_verified) blockers.push("webhook_not_verified_in_ledger");
  }
  if (connection_verified && !live_certified) {
    if (!evidence.outbound_template) blockers.push("no_live_outbound_template_evidence");
    if (!evidence.inbound_message) blockers.push("no_live_inbound_evidence");
  }

  const meta_api_connection_status: TenantWaHealth["meta_api_connection_status"] =
    mode === "demo"
      ? "demo"
      : status.last_connection_test_ok === true && status.connection_status === "connected"
        ? "verified"
        : status.last_connection_test_ok === false
          ? "failed"
          : "not_tested";

  const certification_state = highestCertification({
    configuration_ready,
    connection_verified,
    live_certified,
  });

  return {
    account_id: account.id,
    slug: account.slug,
    is_demo: account.is_demo,
    mode,
    connection_status: status.connection_status,
    phone_number_configured: phoneConfigured,
    phone_registration_status,
    waba_configured: wabaConfigured,
    access_token_configured: status.configured,
    token_encryption_ok,
    webhook_verify_configured:
      status.webhook_verify_token_configured ||
      platform.checks.some(
        (c) =>
          (c.name === "WHATSAPP_WEBHOOK_VERIFY_TOKEN" || c.name === "WHATSAPP_VERIFY_TOKEN") &&
          c.present,
      ),
    webhook_inbound_evidence:
      evidence.inbound_message || Boolean(inbound?.provider_message_id),
    meta_api_connection_status,
    template_sync_status: templates_synced_at ? "synced" : "never",
    last_connection_test_at: status.last_connection_test_at,
    last_connection_test_ok: status.last_connection_test_ok,
    templates_synced_at,
    last_wa_error: sanitizeWaDiagnostic(errRow?.last_wa_error),
    last_inbound_at: inbound?.created_at ?? null,
    last_inbound_provider_message_id_sanitized: sanitizeMetaMessageId(inbound?.provider_message_id),
    last_outbound_live_at: outboundLive?.created_at ?? null,
    last_outbound_provider_message_id_sanitized: sanitizeMetaMessageId(
      outboundLive?.provider_message_id,
    ),
    last_delivery_or_read_at: deliveryOrRead?.created_at ?? null,
    configuration_ready,
    connection_verified,
    live_certified,
    template_certified,
    certification_state,
    evidence,
    tenant_live_ready: connection_verified,
    overall_live_ready: connection_verified,
    blockers: live_certified ? [] : blockers,
  };
}

export type WhatsAppAdminHealthReport = {
  generated_at: string;
  /** Highest achieved certification across platform + any tenant. */
  certification_state: CertificationState;
  configuration_ready: boolean;
  connection_verified: boolean;
  /** Never true from configuration checks alone. */
  live_certified: boolean;
  /** @deprecated Prefer certification_state */
  live_ready: boolean;
  /** @deprecated Prefer certification_state */
  staging_certification: "BLOCKED" | "READY_FOR_META_TRAFFIC" | "LIVE_CERTIFIED";
  platform: PlatformDiagnostics;
  webhook: {
    path: string;
    signature_enforced: boolean;
    verify_token_configured: boolean;
    /** True only when some tenant has inbound provider_message_id evidence. */
    inbound_verified: boolean;
    status: "not_configured" | "configured_unverified" | "inbound_evidence";
  };
  tenants: TenantWaHealth[];
  evidence_history: CertificationEvidenceRow[];
  multi_tenant: { ok: boolean; tenant_ids: string[] };
  summary: {
    total_accounts_with_wa: number;
    live_mode_accounts: number;
    connected_accounts: number;
    configuration_ready_accounts: number;
    connection_verified_accounts: number;
    live_certified_accounts: number;
    template_certified_accounts: number;
    overall_live_ready_accounts: number;
  };
  operator_notes: string[];
};

/** Super-admin connection health across dealers. */
export async function getWhatsAppAdminHealthReport(): Promise<WhatsAppAdminHealthReport> {
  await ensureSeeded();
  const platform = await getWhatsAppPlatformEnvDiagnostics();
  const rows = await sql<{ id: string }>(
    `select a.id from accounts a
     where exists (select 1 from account_wa w where w.account_id=a.id)
        or exists (select 1 from wa_credentials c where c.account_id=a.id)
     order by a.created_at desc
     limit 100`,
  );
  const tenants: TenantWaHealth[] = [];
  for (const row of rows) {
    tenants.push(await getTenantWhatsAppHealth(row.id));
  }

  const live_mode_accounts = tenants.filter((t) => t.mode === "live").length;
  const connected_accounts = tenants.filter((t) => t.connection_status === "connected").length;
  const configuration_ready_accounts = tenants.filter((t) => t.configuration_ready).length;
  const connection_verified_accounts = tenants.filter((t) => t.connection_verified).length;
  const live_certified_accounts = tenants.filter((t) => t.live_certified).length;
  const template_certified_accounts = tenants.filter((t) => t.template_certified).length;
  const inbound_verified = tenants.some((t) => t.webhook_inbound_evidence);

  const configuration_ready = platform.configuration_ready && configuration_ready_accounts > 0;
  const connection_verified = platform.configuration_ready && connection_verified_accounts > 0;
  const live_certified = live_certified_accounts > 0;

  const certification_state = highestCertification({
    configuration_ready,
    connection_verified,
    live_certified,
  });

  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const platformRuntime = await getPlatformMetaRuntimeConfig();
  const verifyConfigured = Boolean(platformRuntime.webhook_verify_token);
  const signature_enforced =
    process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim() === "1" ||
    process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim()?.toLowerCase() === "true" ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.COMMUNICATIONS_PROVIDER_MODE === "live";

  const evidence_history = await listCertificationEvidence({
    environment: resolveCertificationEnvironment(),
    limit: 40,
  });
  const multi_tenant = await multiTenantCertificationReady();

  const operator_notes: string[] = [];
  if (!platform.configuration_ready) {
    operator_notes.push(
      "Platform Meta/encryption secrets missing on this runtime — Configuration Ready cannot pass.",
    );
  }
  if (platform.configuration_ready && configuration_ready_accounts === 0) {
    operator_notes.push(
      "Platform env OK but no live tenant has WABA + phone + decryptable token.",
    );
  }
  if (connection_verified_accounts === 0) {
    operator_notes.push(
      "Connection Verified requires Meta API evidence plus webhook verification in the staging evidence ledger.",
    );
  }
  if (live_certified_accounts === 0) {
    operator_notes.push(
      "Live Certified requires ledger rows for live inbound + outbound template — never granted from config or fixtures.",
    );
  }
  if (!multi_tenant.ok) {
    operator_notes.push(
      "Multi-tenant certification requires ≥2 tenants with Live Certified evidence in staging.",
    );
  }

  return {
    generated_at: new Date().toISOString(),
    certification_state,
    configuration_ready,
    connection_verified,
    live_certified,
    live_ready: connection_verified,
    staging_certification: live_certified
      ? "LIVE_CERTIFIED"
      : connection_verified
        ? "READY_FOR_META_TRAFFIC"
        : "BLOCKED",
    platform,
    webhook: {
      path: platformRuntime.webhook_callback_path || "/api/webhooks/whatsapp",
      signature_enforced,
      verify_token_configured: verifyConfigured,
      inbound_verified,
      status: inbound_verified
        ? "inbound_evidence"
        : verifyConfigured
          ? "configured_unverified"
          : "not_configured",
    },
    tenants,
    evidence_history,
    multi_tenant,
    summary: {
      total_accounts_with_wa: tenants.length,
      live_mode_accounts,
      connected_accounts,
      configuration_ready_accounts,
      connection_verified_accounts,
      live_certified_accounts,
      template_certified_accounts,
      overall_live_ready_accounts: connection_verified_accounts,
    },
    operator_notes,
  };
}

/**
 * Public readiness flags for dealer WhatsApp status responses.
 */
export async function getDealerWhatsAppReadinessFlags(accountId: string) {
  const health = await getTenantWhatsAppHealth(accountId);
  const platform = await getWhatsAppPlatformEnvDiagnostics();
  return {
    demo_ok: platform.demo_allowed,
    configuration_ready: health.configuration_ready,
    connection_verified: health.connection_verified,
    live_certified: health.live_certified,
    template_certified: health.template_certified,
    certification_state: health.certification_state,
    live_ready: health.connection_verified,
    tenant_live_ready: health.connection_verified,
    platform_live_ready: platform.platform_live_ready,
    staging_certification: health.live_certified
      ? ("LIVE_CERTIFIED" as const)
      : health.connection_verified
        ? ("READY_FOR_META_TRAFFIC" as const)
        : ("BLOCKED" as const),
    blockers: health.blockers,
  };
}
