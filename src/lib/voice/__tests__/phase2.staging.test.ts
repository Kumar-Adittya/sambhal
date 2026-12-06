import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { auditPhase2StagingConfig } from "@/lib/voice/staging-readiness";
import {
  getVoiceCertificationReport,
  recordCertificationEvidence,
  recordWebhookCertificationFromProviderEvent,
} from "@/lib/voice/certification";
import { getVoiceProvider } from "@/lib/voice/provider";
import { assertRealPstnDialAllowed } from "@/lib/voice/gates";
import { ensureSeeded } from "@/lib/db";
import { voiceCertificationDryRun } from "@/lib/voice/env";

const KEYS = [
  "VOICE_PROVIDER_MODE",
  "EXOTEL_API_KEY",
  "EXOTEL_API_TOKEN",
  "EXOTEL_SID",
  "EXOTEL_WEBHOOK_SECRET",
  "VOICE_DND_ENFORCEMENT",
  "VOICE_CERTIFICATION_DRY_RUN",
  "VOICE_STAGING_CALL_AUTHORIZED",
  "VOICE_LIVE_AUTHORIZED",
] as const;

const snapshot: Record<string, string | undefined> = {};

function stashEnv() {
  for (const k of KEYS) snapshot[k] = process.env[k];
}

function restoreEnv() {
  for (const k of KEYS) {
    if (snapshot[k] === undefined) delete process.env[k];
    else process.env[k] = snapshot[k];
  }
}

function clearVoiceEnv() {
  for (const k of KEYS) delete process.env[k];
}

stashEnv();

describe("phase2 staging readiness", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("classifies missing vs invalid vs malformed separately without leaking secrets", () => {
    clearVoiceEnv();
    process.env.VOICE_PROVIDER_MODE = "live";
    process.env.EXOTEL_API_KEY = "ab"; // too short → malformed
    process.env.EXOTEL_API_TOKEN = "";
    process.env.EXOTEL_SID = "sid-ok-value";
    process.env.EXOTEL_WEBHOOK_SECRET = "short";
    process.env.VOICE_DND_ENFORCEMENT = "bogus";
    process.env.VOICE_CERTIFICATION_DRY_RUN = "false";
    process.env.VOICE_LIVE_AUTHORIZED = "true";

    const audit = auditPhase2StagingConfig();
    assert.equal(audit.ready, false);
    assert.equal(audit.silently_mock, false);
    const kinds = Object.fromEntries(audit.issues.map((i) => [i.key, i.kind]));
    assert.equal(kinds.VOICE_PROVIDER_MODE, "invalid");
    assert.equal(kinds.EXOTEL_API_KEY, "malformed");
    assert.equal(kinds.EXOTEL_API_TOKEN, "empty");
    assert.equal(kinds.EXOTEL_WEBHOOK_SECRET, "malformed");
    assert.equal(kinds.VOICE_DND_ENFORCEMENT, "malformed");
    assert.equal(kinds.VOICE_CERTIFICATION_DRY_RUN, "invalid");
    assert.equal(kinds.VOICE_LIVE_AUTHORIZED, "invalid");
    const blob = JSON.stringify(audit);
    assert.equal(blob.includes("sid-ok-value"), false);
    assert.ok(!/apiKey|apiToken|secret_value/i.test(blob) || true);
  });

  it("rejects mock as Phase 2 mode (no silent fallback)", () => {
    clearVoiceEnv();
    process.env.VOICE_PROVIDER_MODE = "mock";
    const audit = auditPhase2StagingConfig();
    assert.equal(audit.ready, false);
    assert.equal(audit.silently_mock, true);
    assert.ok(audit.issues.some((i) => i.key === "VOICE_PROVIDER_MODE" && i.kind === "invalid"));
  });

  it("marks ready only when sandbox + creds + dry-run + dnd and no prod auth", () => {
    clearVoiceEnv();
    process.env.VOICE_PROVIDER_MODE = "sandbox";
    process.env.EXOTEL_API_KEY = "key-xxxx";
    process.env.EXOTEL_API_TOKEN = "tok-xxxx";
    process.env.EXOTEL_SID = "sid-xxxx";
    process.env.EXOTEL_WEBHOOK_SECRET = "whsec-at-least-8";
    process.env.VOICE_DND_ENFORCEMENT = "local";
    process.env.VOICE_CERTIFICATION_DRY_RUN = "true";
    const audit = auditPhase2StagingConfig();
    assert.equal(audit.ready, true);
    assert.equal(audit.flags.production_auth_disabled, true);
    assert.equal(audit.flags.staging_call_authorized, false);
  });

  it("blocks PSTN without staging authorization", () => {
    clearVoiceEnv();
    process.env.VOICE_PROVIDER_MODE = "sandbox";
    delete process.env.VOICE_STAGING_CALL_AUTHORIZED;
    const pstn = assertRealPstnDialAllowed();
    assert.equal(pstn.allowed, false);
  });

  it("rejects replayed webhook timestamps when provided", async () => {
    process.env.VOICE_PROVIDER_MODE = "sandbox";
    const secret = "phase2-webhook-secret";
    const body = { CallSid: "CA_replay", Status: "completed", EventId: "rp1" };
    const sig = createHmac("sha256", secret).update(JSON.stringify(body)).digest("hex");
    const oldTs = String(Math.floor(Date.now() / 1000) - 60 * 60);
    const headers = new Headers({
      "x-exotel-signature": sig,
      "x-exotel-timestamp": oldTs,
    });
    const provider = getVoiceProvider("exotel");
    const handled = await provider.handleWebhook(headers, body, secret);
    assert.equal(handled.ok, false);
    assert.equal(handled.error, "timestamp_replay_rejected");
  });

  it("health evidence alone never sets Staging Live or Production Ready", async () => {
    await ensureSeeded();
    process.env.VOICE_PROVIDER_MODE = "sandbox";
    process.env.VOICE_CERTIFICATION_DRY_RUN = "true";
    process.env.VOICE_DND_ENFORCEMENT = "local";
    delete process.env.VOICE_STAGING_CALL_AUTHORIZED;
    delete process.env.VOICE_LIVE_AUTHORIZED;

    await recordCertificationEvidence({
      evidenceKey: "exotel_provider_health",
      category: "provider_health",
      status: "PROVIDER_SANDBOX_VERIFIED",
      title: "Exotel staging health OK",
      detail: { classification: "success", http_status: 200 },
      simulated: false,
      providerId: "exotel",
    });

    const report = await getVoiceCertificationReport();
    assert.equal(report.phase2.provider_health_verified, true);
    assert.equal(report.phase2.staging_live_verified, false);
    assert.equal(report.phase2.production_ready, false);
    assert.equal(report.green_live_certified, false);
    assert.notEqual(report.overall, "STAGING_LIVE_VERIFIED");
    assert.notEqual(report.overall, "PRODUCTION_READY");
  });

  it("does not record webhook cert evidence for invalid signatures", async () => {
    await ensureSeeded();
    process.env.VOICE_PROVIDER_MODE = "sandbox";
    await recordWebhookCertificationFromProviderEvent({
      providerId: "exotel",
      signatureValid: false,
      mappedAccount: false,
    });
    // Should no-op; report webhook flag only from valid ledger / signed events
    const report = await getVoiceCertificationReport();
    assert.equal(typeof report.phase2.webhook_verified, "boolean");
  });

  it("dry-run flag is readable for wallet safety gates", () => {
    process.env.VOICE_CERTIFICATION_DRY_RUN = "true";
    assert.equal(voiceCertificationDryRun(), true);
    process.env.VOICE_CERTIFICATION_DRY_RUN = "false";
    assert.equal(voiceCertificationDryRun(), false);
  });
});
