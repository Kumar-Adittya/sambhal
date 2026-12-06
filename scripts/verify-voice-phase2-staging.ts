/**
 * Phase 2 — Exotel staging connectivity & webhook certification preflight.
 *
 * No PSTN. No fabricated webhook evidence. Never prints secret values.
 *
 *   npx tsx scripts/verify-voice-phase2-staging.ts
 *   npm run verify:voice-phase2
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { auditPhase2StagingConfig } from "../src/lib/voice/staging-readiness";
import {
  checkExotelConnectivity,
  getVoiceCertificationReport,
  runPhase2ExotelHealthAndRecord,
} from "../src/lib/voice/certification";
import { assertRealPstnDialAllowed } from "../src/lib/voice/gates";
import { voiceCertificationDryRun, voiceProviderMode } from "../src/lib/voice/env";

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const s = line.trim();
    if (!s || s.startsWith("#") || !s.includes("=")) continue;
    const eq = s.indexOf("=");
    const key = s.slice(0, eq).trim();
    let val = s.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

function groupIssues(issues: { key: string; kind: string; detail: string }[]) {
  const missing: string[] = [];
  const empty: string[] = [];
  const malformed: string[] = [];
  const invalid: string[] = [];
  for (const i of issues) {
    const line = `${i.key}: ${i.detail}`;
    if (i.kind === "missing") missing.push(line);
    else if (i.kind === "empty") empty.push(line);
    else if (i.kind === "malformed") malformed.push(line);
    else invalid.push(line);
  }
  return { missing, empty, malformed, invalid };
}

async function main() {
  loadEnvFile(resolve(process.cwd(), ".env.local"));
  loadEnvFile(resolve(process.cwd(), ".env"));

  const host =
    process.env.VERCEL_URL ||
    process.env.VOICE_STAGING_HOST ||
    process.env.HOSTNAME ||
    "local";
  const startedAt = new Date().toISOString();

  console.log("=== Voice Phase 2 staging connectivity ===");
  console.log(
    JSON.stringify(
      {
        host,
        started_at: startedAt,
        provider_mode: voiceProviderMode(),
        certification_dry_run: voiceCertificationDryRun(),
        note: "Secrets never printed. No PSTN in this script.",
      },
      null,
      2,
    ),
  );

  const audit = auditPhase2StagingConfig();
  const grouped = groupIssues(audit.issues);
  console.log(
    JSON.stringify(
      {
        config_audit: {
          ready: audit.ready,
          silently_mock: audit.silently_mock,
          providerMode: audit.providerMode,
          present_keys: audit.present,
          flags: audit.flags,
          issues: grouped,
        },
      },
      null,
      2,
    ),
  );

  const pstn = assertRealPstnDialAllowed();
  console.log(
    JSON.stringify(
      {
        dial_safety: {
          pstn_allowed: pstn.allowed,
          pstn_reason: pstn.allowed ? null : pstn.reason,
          wallet_dry_run: voiceCertificationDryRun(),
        },
      },
      null,
      2,
    ),
  );

  let health: Awaited<ReturnType<typeof runPhase2ExotelHealthAndRecord>> | null = null;
  if (audit.ready && !audit.silently_mock) {
    health = await runPhase2ExotelHealthAndRecord({ host, recordedBy: "phase2_script" });
    console.log(
      JSON.stringify(
        {
          exotel_health: {
            ok: health.ok,
            blocked: health.blocked,
            reason: "blocked" in health && health.blocked ? health.reason : null,
            timestamp: health.timestamp,
            result:
              "result" in health && health.result
                ? {
                    classification: health.result.classification,
                    http_status: health.result.httpStatus ?? null,
                    http_attempted: health.result.httpAttempted,
                    error: health.result.error || null,
                    simulated: health.result.simulated,
                  }
                : null,
          },
        },
        null,
        2,
      ),
    );
  } else {
    const probe = await checkExotelConnectivity();
    console.log(
      JSON.stringify(
        {
          exotel_health: {
            skipped: true,
            reason: audit.silently_mock
              ? "VOICE_PROVIDER_MODE not sandbox — no silent mock fallback"
              : "config_not_ready",
            probe_classification: probe.classification,
            http_attempted: probe.httpAttempted,
            http_status: probe.httpStatus ?? null,
            timestamp: probe.timestamp,
          },
        },
        null,
        2,
      ),
    );
  }

  const report = await getVoiceCertificationReport();
  console.log(
    JSON.stringify(
      {
        readiness_flags: {
          configuration_ready: report.phase2.configuration_ready,
          provider_health_verified: report.phase2.provider_health_verified,
          webhook_verified: report.phase2.webhook_verified,
          compliance_ready: report.phase2.compliance_ready,
          staging_live_verified: report.phase2.staging_live_verified,
          production_ready: report.phase2.production_ready,
        },
        overall: report.overall,
        green_live_certified: report.green_live_certified,
        last_signed_exotel_webhook: report.readiness.last_signed_exotel_webhook
          ? { created_at: report.readiness.last_signed_exotel_webhook.created_at }
          : null,
        note:
          "Webhook Verified requires a real signed Exotel callback. Health alone never sets Staging Live or Production Ready.",
      },
      null,
      2,
    ),
  );

  const blockers: string[] = [];
  if (!audit.ready) blockers.push("configuration_not_ready");
  if (audit.silently_mock) blockers.push("provider_mode_mock_or_unset");
  if (!report.phase2.provider_health_verified) blockers.push("provider_health_unverified");
  if (!report.phase2.webhook_verified) blockers.push("signed_webhook_evidence_missing");
  blockers.push("staging_live_out_of_scope_phase2");
  blockers.push("production_ready_out_of_scope_phase2");

  console.log(
    JSON.stringify(
      {
        phase2_verdict: report.phase2.provider_health_verified && report.phase2.webhook_verified
          ? "CONNECTIVITY_PARTIAL_OK"
          : "BLOCKED",
        remaining_blockers: blockers,
        finished_at: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  // Exit 0 even when blocked — this is an evidence report, not a CI gate that invents green.
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
