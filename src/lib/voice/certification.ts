import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  hasExotelEnvCredentials,
  voiceCertificationDryRun,
  voiceDndEnforcement,
  voiceLiveAuthorized,
  voiceProviderMode,
  voiceStagingCallAuthorized,
} from "@/lib/voice/env";
import { getVoiceProvider } from "@/lib/voice/provider";
import { hasExotelCreds } from "@/lib/voice/adapters/exotel";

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
  // Never persist secrets or full phones in detail
  const safe = { ...(input.detail || {}) };
  for (const k of Object.keys(safe)) {
    if (/secret|token|password|apiKey|api_key/i.test(k)) delete safe[k];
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

export async function checkExotelConnectivity(creds: {
  apiKey?: string;
  apiToken?: string;
  sid?: string;
  subdomain?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  simulated: boolean;
  httpAttempted: boolean;
}> {
  const provider = getVoiceProvider("exotel");
  if (!hasExotelCreds(creds)) {
    return {
      ok: false,
      error: "Exotel credentials missing (apiKey/apiToken/sid)",
      simulated: true,
      httpAttempted: false,
    };
  }
  const mode = voiceProviderMode();
  if (mode === "mock") {
    return {
      ok: false,
      error: "VOICE_PROVIDER_MODE=mock — provider HTTP disabled (not a connectivity pass)",
      simulated: true,
      httpAttempted: false,
    };
  }
  const result = await provider.validateCredentials(creds);
  return {
    ok: result.ok,
    error: result.error,
    simulated: false,
    httpAttempted: true,
  };
}

export async function getVoiceCertificationReport(accountId?: string | null) {
  await ensureSeeded();

  const mode = voiceProviderMode();
  const evidence = await listCertificationEvidence(30);

  const lastWebhook = await sqlOne<{
    provider_id: string;
    signature_valid: boolean;
    processed: boolean;
    created_at: string;
  }>(
    `select provider_id, signature_valid, processed, created_at
     from voice_webhook_events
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

  const credRow = accountId
    ? await sqlOne<{ status: string; public_config: Record<string, unknown> }>(
        `select status, public_config from voice_provider_credentials
         where provider_id = 'exotel' and (account_id = $1 or account_id is null)
         order by case when account_id = $1 then 0 else 1 end limit 1`,
        [accountId],
      )
    : await sqlOne<{ status: string; public_config: Record<string, unknown> }>(
        `select status, public_config from voice_provider_credentials
         where provider_id = 'exotel' order by updated_at desc limit 1`,
      );

  const configReady =
    hasExotelEnvCredentials() ||
    credRow?.status === "configured" ||
    credRow?.status === "verified";

  const automatedEvidence = evidence.find(
    (e) =>
      String((e as { evidence_key: string }).evidence_key) === "automated_voice_suite" &&
      String((e as { status: string }).status) === "AUTOMATED_TESTED",
  );
  const providerHealth = evidence.find(
    (e) =>
      String((e as { evidence_key: string }).evidence_key) === "exotel_provider_health" &&
      String((e as { status: string }).status) === "PROVIDER_SANDBOX_VERIFIED",
  );
  const stagingLive = evidence.find(
    (e) =>
      String((e as { evidence_key: string }).evidence_key) === "exotel_staging_live_call" &&
      String((e as { status: string }).status) === "STAGING_LIVE_VERIFIED" &&
      (e as { simulated?: boolean }).simulated === false,
  );

  const dndMode = voiceDndEnforcement();
  const complianceReady =
    dndMode === "local"
      ? {
          ready: true as const,
          note: "Local suppression/consent only — TRAI DND registry not wired",
          blocks_production: true,
        }
      : dndMode === "required"
        ? {
            ready: false as const,
            note: "DND enforcement=required; remote verifier must be ready",
            blocks_production: true,
          }
        : {
            ready: false as const,
            note: "Provider DND mode without verified remote readiness",
            blocks_production: true,
          };

  const statuses: {
    key: ReleaseStatus;
    active: boolean;
    note: string;
  }[] = [
    {
      key: "IMPLEMENTED",
      active: true,
      note: "Call campaign module and Exotel adapter are in codebase",
    },
    {
      key: "AUTOMATED_TESTED",
      active: Boolean(automatedEvidence),
      note: automatedEvidence
        ? "Automated certification suite recorded"
        : "Run npm run test:voice:cert and record evidence",
    },
    {
      key: "PROVIDER_SANDBOX_VERIFIED",
      active: Boolean(providerHealth),
      note: providerHealth
        ? "Exotel health check evidence recorded (non-mock HTTP)"
        : "BLOCKED until Exotel staging credentials + sandbox HTTP health succeed",
    },
    {
      key: "STAGING_LIVE_VERIFIED",
      active: Boolean(stagingLive),
      note: stagingLive
        ? "Authorized staging PSTN evidence recorded"
        : "BLOCKED — requires VOICE_STAGING_CALL_AUTHORIZED + operator-approved test call",
    },
    {
      key: "PRODUCTION_READY",
      active: false,
      note: "Never granted from mock tests; requires staging live + compliance + deploy approval",
    },
    {
      key: "BLOCKED",
      active: !providerHealth || !stagingLive || complianceReady.blocks_production,
      note: "See blockers list — live certified green is not shown from mock alone",
    },
  ];

  // Highest honest status (never PRODUCTION_READY here)
  let overall: ReleaseStatus = "IMPLEMENTED";
  if (automatedEvidence) overall = "AUTOMATED_TESTED";
  if (providerHealth) overall = "PROVIDER_SANDBOX_VERIFIED";
  if (stagingLive) overall = "STAGING_LIVE_VERIFIED";
  if (!providerHealth || !stagingLive) {
    // Keep overall as highest achieved, but surface BLOCKED separately
  }

  return {
    overall,
    statuses,
    runtime: {
      mode,
      live_authorized: voiceLiveAuthorized(),
      staging_call_authorized: voiceStagingCallAuthorized(),
      certification_dry_run: voiceCertificationDryRun(),
      dnd_enforcement: dndMode,
    },
    readiness: {
      configuration: configReady,
      provider_connectivity: Boolean(providerHealth),
      webhook_verification: Boolean(lastWebhook?.signature_valid),
      compliance: complianceReady,
      last_successful_staging_call: lastNonSimCall || null,
      last_webhook: lastWebhook || null,
      failed_calls_7d: failedCalls?.c || 0,
      dispatch_lease: lease || null,
      wallet_dry_run: voiceCertificationDryRun(),
    },
    evidence,
    green_live_certified: false, // explicitly never true from mock
  };
}
