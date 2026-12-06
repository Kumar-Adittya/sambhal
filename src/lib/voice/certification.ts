import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  exotelEnvCredentials,
  hasExotelEnvCredentials,
  voiceCertificationDryRun,
  voiceDndEnforcement,
  voiceLiveAuthorized,
  voiceProviderMode,
  voiceStagingCallAuthorized,
} from "@/lib/voice/env";
import { probeExotelAccount } from "@/lib/voice/adapters/exotel";
import { auditPhase2StagingConfig } from "@/lib/voice/staging-readiness";
import { assertRealPstnDialAllowed } from "@/lib/voice/gates";

export type ReleaseStatus =
  | "IMPLEMENTED"
  | "AUTOMATED_TESTED"
  | "PROVIDER_SANDBOX_VERIFIED"
  | "STAGING_LIVE_VERIFIED"
  | "PRODUCTION_READY"
  | "BLOCKED";

export async function recordCertificationEvidence(input: {
  evidenceKey: string;
  category: string;
  status: string;
  title: string;
  detail?: Record<string, unknown>;
  simulated?: boolean;
  providerId?: string | null;
  recordedBy?: string | null;
}) {
  await ensureSeeded();
  const safe = { ...(input.detail || {}) };
  for (const k of Object.keys(safe)) {
    if (/secret|token|password|apiKey|api_key|authorization/i.test(k)) delete safe[k];
  }
  await sql(
    `insert into voice_certification_evidence
      (evidence_key, category, status, title, detail, simulated, provider_id, recorded_by)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)
     on conflict (evidence_key) do update set
       status = excluded.status,
       title = excluded.title,
       detail = excluded.detail,
       simulated = excluded.simulated,
       provider_id = excluded.provider_id,
       recorded_by = excluded.recorded_by,
       created_at = now()`,
    [
      input.evidenceKey,
      input.category,
      input.status,
      input.title,
      JSON.stringify(safe),
      input.simulated ?? true,
      input.providerId || null,
      input.recordedBy || null,
    ],
  );
}

export async function listCertificationEvidence(limit = 50) {
  await ensureSeeded();
  return sql(
    `select evidence_key, category, status, title, detail, simulated, provider_id, recorded_by, created_at
     from voice_certification_evidence
     order by created_at desc
     limit $1`,
    [limit],
  );
}

export async function checkExotelConnectivity(creds?: {
  apiKey?: string;
  apiToken?: string;
  sid?: string;
  subdomain?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  simulated: boolean;
  httpAttempted: boolean;
  httpStatus?: number;
  classification:
    | "success"
    | "auth_failure"
    | "network_failure"
    | "provider_error"
    | "config_blocked"
    | "missing_credentials";
  timestamp: string;
}> {
  const timestamp = new Date().toISOString();
  const resolved = creds || exotelEnvCredentials();
  const probe = await probeExotelAccount(resolved);
  return {
    ok: probe.ok,
    error: probe.error,
    simulated: false,
    httpAttempted: probe.classification !== "missing_credentials" && probe.classification !== "config_blocked",
    httpStatus: probe.httpStatus,
    classification: probe.classification,
    timestamp,
  };
}

export async function runPhase2ExotelHealthAndRecord(input?: {
  recordedBy?: string | null;
  host?: string | null;
}) {
  const audit = auditPhase2StagingConfig();
  const timestamp = new Date().toISOString();

  if (audit.silently_mock || audit.providerMode !== "sandbox") {
    await recordCertificationEvidence({
      evidenceKey: "exotel_provider_health",
      category: "provider_health",
      status: "BLOCKED",
      title: "Exotel health blocked — VOICE_PROVIDER_MODE must be sandbox",
      detail: {
        timestamp,
        host: input?.host || null,
        classification: "config_blocked",
        issues: audit.issues.map((i) => ({ key: i.key, kind: i.kind })),
        silently_mock: audit.silently_mock,
      },
      simulated: true,
      providerId: "exotel",
      recordedBy: input?.recordedBy || null,
    });
    return {
      ok: false as const,
      blocked: true as const,
      reason: "provider_mode_not_sandbox",
      audit,
      timestamp,
    };
  }

  const result = await checkExotelConnectivity();
  const verified = result.ok && result.classification === "success" && result.httpAttempted;
  await recordCertificationEvidence({
    evidenceKey: "exotel_provider_health",
    category: "provider_health",
    status: verified ? "PROVIDER_SANDBOX_VERIFIED" : "BLOCKED",
    title: verified ? "Exotel staging health OK" : "Exotel staging health failed",
    detail: {
      timestamp: result.timestamp,
      host: input?.host || null,
      http_status: result.httpStatus ?? null,
      classification: result.classification,
      http_attempted: result.httpAttempted,
      error: result.error || null,
      // no secrets, no account payloads
    },
    simulated: false,
    providerId: "exotel",
    recordedBy: input?.recordedBy || null,
  });
  return { ok: verified, blocked: false as const, result, audit, timestamp: result.timestamp };
}

/** Record webhook certification only from real signed provider traffic (never fabricated). */
export async function recordWebhookCertificationFromProviderEvent(input: {
  providerId: string;
  signatureValid: boolean;
  providerEventId?: string | null;
  mappedAccount: boolean;
  error?: string | null;
}) {
  if (input.providerId !== "exotel") return;
  const mode = voiceProviderMode();
  if (mode === "mock") return;
  if (!input.signatureValid) return;

  await recordCertificationEvidence({
    evidenceKey: "exotel_webhook_verified",
    category: "webhook",
    status: "PROVIDER_SANDBOX_VERIFIED",
    title: "Exotel signed webhook accepted",
    detail: {
      timestamp: new Date().toISOString(),
      signature_valid: true,
      mapped_account: input.mappedAccount,
      provider_event_id_present: Boolean(input.providerEventId),
      error: input.error || null,
      note: "Recorded from live provider callback — not a manually inserted event",
    },
    simulated: false,
    providerId: "exotel",
  });
}

export async function getVoiceCertificationReport(accountId?: string | null) {
  await ensureSeeded();
  void accountId;

  const mode = voiceProviderMode();
  const evidence = await listCertificationEvidence(30);
  const configAudit = auditPhase2StagingConfig();

  const lastWebhook = await sqlOne<{
    provider_id: string;
    signature_valid: boolean;
    processed: boolean;
    created_at: string;
    error: string | null;
  }>(
    `select provider_id, signature_valid, processed, created_at, error
     from voice_webhook_events
     order by created_at desc limit 1`,
  );

  const lastSignedWebhook = await sqlOne<{
    provider_id: string;
    created_at: string;
    processed: boolean;
  }>(
    `select provider_id, created_at, processed from voice_webhook_events
     where signature_valid is true and provider_id = 'exotel'
     order by created_at desc limit 1`,
  );

  const lastNonSimCall = await sqlOne<{
    id: string;
    provider_id: string;
    status: string;
    created_at: string;
  }>(
    `select id, provider_id, status, created_at from voice_calls
     where provider_id <> 'mock'
     order by created_at desc limit 1`,
  );

  const failedCalls = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_calls where status = 'FAILED'
     and created_at >= now() - interval '7 days'`,
  );

  const lease = await sqlOne<{ expires_at: string; last_result: unknown }>(
    `select expires_at, last_result from worker_leases where lease_name = 'voice_dispatch'`,
  );

  const findEv = (key: string, status?: string) =>
    evidence.find((e) => {
      const row = e as { evidence_key: string; status: string; simulated?: boolean };
      if (row.evidence_key !== key) return false;
      if (status && row.status !== status) return false;
      return true;
    });

  const automatedEvidence = findEv("automated_voice_suite", "AUTOMATED_TESTED");
  const providerHealth = findEv("exotel_provider_health", "PROVIDER_SANDBOX_VERIFIED");
  const webhookEvidence = findEv("exotel_webhook_verified");
  const stagingLive = evidence.find((e) => {
    const row = e as { evidence_key: string; status: string; simulated?: boolean };
    return (
      row.evidence_key === "exotel_staging_live_call" &&
      row.status === "STAGING_LIVE_VERIFIED" &&
      row.simulated === false
    );
  });

  const dndMode = voiceDndEnforcement();
  const dndExplicit = Boolean((process.env.VOICE_DND_ENFORCEMENT || "").trim());
  const complianceReady = {
    // Phase 2: require explicit VOICE_DND_ENFORCEMENT (do not treat unset default as certified).
    ready:
      dndExplicit &&
      (dndMode === "local" || dndMode === "provider" || dndMode === "required"),
    note: !dndExplicit
      ? "VOICE_DND_ENFORCEMENT unset — set local|provider|required for Phase 2"
      : dndMode === "local"
        ? "DND enforcement enabled (local). Registry sync still blocks production promo voice."
        : `DND enforcement=${dndMode}`,
    blocks_production: true as const,
  };

  const configurationReady = configAudit.ready;
  const providerHealthVerified = Boolean(providerHealth);
  // Webhook verified only from ledger evidence of real signed Exotel callback — not health alone.
  const webhookVerified = Boolean(webhookEvidence) || Boolean(lastSignedWebhook);
  const stagingLiveVerified = Boolean(stagingLive);
  const productionReady = false;

  const pstn = assertRealPstnDialAllowed();
  const phase2DialBlocked =
    !voiceStagingCallAuthorized() &&
    (mode === "sandbox" || mode === "mock" || !voiceLiveAuthorized());

  const statuses: { key: ReleaseStatus; active: boolean; note: string }[] = [
    { key: "IMPLEMENTED", active: true, note: "Module present" },
    {
      key: "AUTOMATED_TESTED",
      active: Boolean(automatedEvidence),
      note: automatedEvidence ? "Suite recorded" : "Run test:voice:cert",
    },
    {
      key: "PROVIDER_SANDBOX_VERIFIED",
      active: providerHealthVerified,
      note: providerHealthVerified
        ? "Health evidence recorded"
        : "Blocked until sandbox HTTP health succeeds",
    },
    {
      key: "STAGING_LIVE_VERIFIED",
      active: stagingLiveVerified,
      note: "Requires authorized PSTN — health/webhook alone never set this",
    },
    {
      key: "PRODUCTION_READY",
      active: false,
      note: "Not granted in Phase 2",
    },
    {
      key: "BLOCKED",
      active: !providerHealthVerified || !webhookVerified || !stagingLiveVerified,
      note: "Phase 2 connectivity incomplete until health + signed webhook evidence exist",
    },
  ];

  let overall: ReleaseStatus = "IMPLEMENTED";
  if (automatedEvidence) overall = "AUTOMATED_TESTED";
  if (providerHealthVerified) overall = "PROVIDER_SANDBOX_VERIFIED";
  // Do not promote to STAGING_LIVE from health/webhook
  if (stagingLiveVerified) overall = "STAGING_LIVE_VERIFIED";

  return {
    overall,
    statuses,
    phase2: {
      configuration_ready: configurationReady,
      provider_health_verified: providerHealthVerified,
      webhook_verified: webhookVerified,
      compliance_ready: complianceReady.ready,
      staging_live_verified: stagingLiveVerified,
      production_ready: productionReady,
      config_audit: configAudit,
      pstn_dial_allowed: pstn.allowed,
      pstn_block_reason: pstn.allowed ? null : pstn.reason,
      phase2_pstn_blocked: phase2DialBlocked,
      wallet_dry_run: voiceCertificationDryRun(),
    },
    runtime: {
      mode,
      live_authorized: voiceLiveAuthorized(),
      staging_call_authorized: voiceStagingCallAuthorized(),
      certification_dry_run: voiceCertificationDryRun(),
      dnd_enforcement: dndMode,
      exotel_env_creds_present: hasExotelEnvCredentials(),
    },
    readiness: {
      configuration: configurationReady,
      provider_connectivity: providerHealthVerified,
      webhook_verification: webhookVerified,
      compliance: complianceReady,
      last_successful_staging_call: lastNonSimCall || null,
      last_webhook: lastWebhook || null,
      last_signed_exotel_webhook: lastSignedWebhook || null,
      failed_calls_7d: failedCalls?.c || 0,
      dispatch_lease: lease || null,
      wallet_dry_run: voiceCertificationDryRun(),
    },
    evidence,
    green_live_certified: false,
  };
}
