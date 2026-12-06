/**
 * WhatsApp live certification evidence ledger.
 * Server-side only. Immutable inserts. Demo/fixture never qualifies as live.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  sanitizeEvidenceDetail,
  sanitizeMetaMessageId,
  sanitizeWaDiagnostic,
} from "@/lib/whatsapp/sanitize-diagnostics";

export type CertificationEnvironment =
  | "staging"
  | "production"
  | "development"
  | "test"
  | "unknown";

export type CertificationEventType =
  | "meta_probe"
  | "webhook_verify"
  | "outbound_template"
  | "outbound_message"
  | "inbound_message"
  | "delivery_status"
  | "template_sync";

export type CertificationEvidenceRow = {
  id: string;
  account_id: string | null;
  waba_id: string | null;
  phone_number_id: string | null;
  environment: CertificationEnvironment;
  event_type: CertificationEventType;
  qualifies_as_live: boolean;
  source: "meta_graph" | "meta_webhook" | "system";
  provider_message_id_sanitized: string | null;
  status: string | null;
  detail: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
  recorded_by: string;
};

export async function ensureWaCertificationEvidenceSchema() {
  await sql(`
    create table if not exists wa_certification_evidence (
      id uuid primary key default gen_random_uuid(),
      account_id uuid references accounts(id) on delete cascade,
      waba_id text,
      phone_number_id text,
      environment text not null
        check (environment in ('staging', 'production', 'development', 'test', 'unknown')),
      event_type text not null
        check (event_type in (
          'meta_probe',
          'webhook_verify',
          'outbound_template',
          'outbound_message',
          'inbound_message',
          'delivery_status',
          'template_sync'
        )),
      qualifies_as_live boolean not null default false,
      source text not null
        check (source in ('meta_graph', 'meta_webhook', 'system')),
      provider_message_id_sanitized text,
      status text,
      detail jsonb not null default '{}'::jsonb,
      occurred_at timestamptz not null default now(),
      created_at timestamptz not null default now(),
      recorded_by text not null default 'system'
    )
  `);
  await sql(`
    create index if not exists wa_certification_evidence_account_idx
      on wa_certification_evidence (account_id, occurred_at desc)
  `);
  await sql(`
    create index if not exists wa_certification_evidence_env_live_idx
      on wa_certification_evidence (environment, qualifies_as_live, event_type, occurred_at desc)
  `);
}

/** Resolve certification environment — staging and production never share a ledger namespace. */
export function resolveCertificationEnvironment(): CertificationEnvironment {
  const explicit = process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT?.trim().toLowerCase();
  if (
    explicit === "staging" ||
    explicit === "production" ||
    explicit === "development" ||
    explicit === "test" ||
    explicit === "unknown"
  ) {
    return explicit;
  }
  if (process.env.NODE_ENV === "test") return "test";
  const vercel = process.env.VERCEL_ENV?.trim().toLowerCase();
  if (vercel === "production") return "production";
  if (vercel === "preview") return "staging";
  if (process.env.NODE_ENV === "production") return "production";
  if (process.env.NODE_ENV === "development") return "development";
  return "unknown";
}

/**
 * Staging certification only counts evidence from the staging environment.
 * Production rows are never mixed into staging PASS decisions.
 */
export function stagingCertificationEnvironment(): CertificationEnvironment {
  return "staging";
}

export type RecordEvidenceInput = {
  accountId?: string | null;
  wabaId?: string | null;
  phoneNumberId?: string | null;
  eventType: CertificationEventType;
  source: "meta_graph" | "meta_webhook" | "system";
  status?: string | null;
  providerMessageId?: string | null;
  detail?: Record<string, unknown>;
  occurredAt?: Date | string;
  recordedBy?: string;
  /** Caller claims live Meta traffic — still gated by simulated/demo/env rules. */
  claimLive?: boolean;
  simulated?: boolean;
  forceDemo?: boolean;
  fixture?: boolean;
};

function computeQualifiesAsLive(input: RecordEvidenceInput, env: CertificationEnvironment): boolean {
  if (!input.claimLive) return false;
  if (input.simulated || input.forceDemo || input.fixture) return false;
  if (process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase() === "mock") return false;
  // Test/fixture harness never qualifies unless explicitly staging with claim
  if (env === "test" || env === "unknown") return false;
  // Staging certification ledger: only staging env rows can qualify for staging PASS
  if (env === "production") return false; // production evidence is separate; never staging-live
  if (env !== "staging" && env !== "development") return false;
  // development may record for local Meta test apps but does not count as staging cert
  if (env === "development") return false;
  if (input.source !== "meta_graph" && input.source !== "meta_webhook") return false;
  return true;
}

/** Insert one immutable evidence row. Never logs credentials. */
export async function recordCertificationEvidence(
  input: RecordEvidenceInput,
): Promise<CertificationEvidenceRow | null> {
  await ensureSeeded();
  await ensureWaCertificationEvidenceSchema();
  const environment = resolveCertificationEnvironment();
  const qualifies_as_live = computeQualifiesAsLive(input, environment);
  const detail = sanitizeEvidenceDetail({
    ...(input.detail || {}),
    qualifies_gate: {
      claimLive: Boolean(input.claimLive),
      simulated: Boolean(input.simulated),
      forceDemo: Boolean(input.forceDemo),
      fixture: Boolean(input.fixture),
      environment,
    },
  });

  const row = await sqlOne<CertificationEvidenceRow>(
    `insert into wa_certification_evidence
       (account_id, waba_id, phone_number_id, environment, event_type, qualifies_as_live,
        source, provider_message_id_sanitized, status, detail, occurred_at, recorded_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,coalesce($11::timestamptz, now()),$12)
     returning *`,
    [
      input.accountId || null,
      input.wabaId?.trim() || null,
      input.phoneNumberId?.trim() || null,
      environment,
      input.eventType,
      qualifies_as_live,
      input.source,
      sanitizeMetaMessageId(input.providerMessageId),
      sanitizeWaDiagnostic(input.status) || input.status || null,
      JSON.stringify(detail),
      input.occurredAt ? new Date(input.occurredAt).toISOString() : null,
      input.recordedBy || "system",
    ],
  );
  return row;
}

export async function listCertificationEvidence(opts?: {
  accountId?: string;
  environment?: CertificationEnvironment;
  liveOnly?: boolean;
  limit?: number;
}): Promise<CertificationEvidenceRow[]> {
  await ensureSeeded();
  await ensureWaCertificationEvidenceSchema();
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 200);
  const env = opts?.environment;
  const rows = await sql<CertificationEvidenceRow>(
    `select * from wa_certification_evidence
     where ($1::uuid is null or account_id = $1::uuid or account_id is null)
       and ($2::text is null or environment = $2)
       and ($3::boolean is false or qualifies_as_live = true)
     order by occurred_at desc
     limit $4`,
    [opts?.accountId || null, env || null, Boolean(opts?.liveOnly), limit],
  );
  return rows.map((r) => ({
    ...r,
    detail:
      r.detail && typeof r.detail === "object"
        ? (r.detail as Record<string, unknown>)
        : {},
  }));
}

export async function hasLiveEvidence(opts: {
  accountId: string;
  eventType: CertificationEventType | CertificationEventType[];
  environment?: CertificationEnvironment;
}): Promise<boolean> {
  await ensureSeeded();
  await ensureWaCertificationEvidenceSchema();
  const types = Array.isArray(opts.eventType) ? opts.eventType : [opts.eventType];
  const env = opts.environment ?? stagingCertificationEnvironment();
  const row = await sqlOne<{ ok: boolean }>(
    `select true as ok from wa_certification_evidence
     where qualifies_as_live = true
       and environment = $1
       and event_type = any($2::text[])
       and (account_id = $3 or (account_id is null and event_type = 'webhook_verify'))
     limit 1`,
    [env, types, opts.accountId],
  );
  return Boolean(row?.ok);
}

export type TenantEvidenceSummary = {
  account_id: string;
  environment: CertificationEnvironment;
  meta_probe_ok: boolean;
  webhook_verified: boolean;
  outbound_template: boolean;
  inbound_message: boolean;
  delivery_or_read: boolean;
  connection_verified_by_evidence: boolean;
  template_certified: boolean;
  live_certified_by_evidence: boolean;
  last_events: CertificationEvidenceRow[];
};

export async function getTenantEvidenceSummary(
  accountId: string,
  environment: CertificationEnvironment = stagingCertificationEnvironment(),
): Promise<TenantEvidenceSummary> {
  await ensureSeeded();
  await ensureWaCertificationEvidenceSchema();

  const meta_probe_ok = await hasEvidenceStatus(accountId, environment, "meta_probe", [
    "ok",
    "success",
    "verified",
  ]);
  const webhook_verified = await hasLiveEvidence({
    accountId,
    eventType: "webhook_verify",
    environment,
  });
  const outbound_template = await hasLiveEvidence({
    accountId,
    eventType: "outbound_template",
    environment,
  });
  const inbound_message = await hasLiveEvidence({
    accountId,
    eventType: "inbound_message",
    environment,
  });
  const delivery_or_read = await sqlOne<{ ok: boolean }>(
    `select true as ok from wa_certification_evidence
     where qualifies_as_live = true
       and environment = $1
       and account_id = $2
       and event_type = 'delivery_status'
       and status in ('delivered','read')
     limit 1`,
    [environment, accountId],
  ).then((r) => Boolean(r?.ok));

  const last_events = await sql<CertificationEvidenceRow>(
    `select * from wa_certification_evidence
     where environment = $1
       and (account_id = $2 or account_id is null)
     order by occurred_at desc
     limit 20`,
    [environment, accountId],
  );

  const connection_verified_by_evidence = meta_probe_ok && webhook_verified;
  const template_certified = outbound_template;
  const live_certified_by_evidence =
    connection_verified_by_evidence && inbound_message && outbound_template;

  return {
    account_id: accountId,
    environment,
    meta_probe_ok,
    webhook_verified,
    outbound_template,
    inbound_message,
    delivery_or_read,
    connection_verified_by_evidence,
    template_certified,
    live_certified_by_evidence,
    last_events,
  };
}

async function hasEvidenceStatus(
  accountId: string,
  environment: CertificationEnvironment,
  eventType: CertificationEventType,
  okStatuses: string[],
) {
  const row = await sqlOne<{ ok: boolean }>(
    `select true as ok from wa_certification_evidence
     where qualifies_as_live = true
       and environment = $1
       and account_id = $2
       and event_type = $3
       and lower(coalesce(status,'')) = any($4::text[])
     limit 1`,
    [environment, accountId, eventType, okStatuses.map((s) => s.toLowerCase())],
  );
  return Boolean(row?.ok);
}

/** Multi-tenant certification: ≥2 distinct tenants with live_certified evidence in staging. */
export async function multiTenantCertificationReady(
  environment: CertificationEnvironment = stagingCertificationEnvironment(),
): Promise<{ ok: boolean; tenant_ids: string[] }> {
  await ensureSeeded();
  await ensureWaCertificationEvidenceSchema();
  const accounts = await sql<{ account_id: string }>(
    `select distinct account_id from wa_certification_evidence
     where qualifies_as_live = true
       and environment = $1
       and account_id is not null
       and event_type = 'outbound_template'`,
    [environment],
  );
  const ready: string[] = [];
  for (const a of accounts) {
    const summary = await getTenantEvidenceSummary(a.account_id, environment);
    if (summary.live_certified_by_evidence) ready.push(a.account_id);
  }
  return { ok: ready.length >= 2, tenant_ids: ready };
}
