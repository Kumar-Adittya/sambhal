/**
 * Certification evidence ledger — fixtures must never qualify as live.
 */
import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";

process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";

const ENV_KEYS = ["WHATSAPP_CERTIFICATION_ENVIRONMENT", "COMMUNICATIONS_PROVIDER_MODE"] as const;
const saved: Record<string, string | undefined> = {};

describe("whatsapp certification evidence ledger", () => {
  before(async () => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    const { ensureSeeded } = await import("@/lib/db");
    await ensureSeeded();
  });

  after(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("demo / fixture / simulated never qualifies as live even when claimLive", async () => {
    process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT = "staging";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    const { recordCertificationEvidence } = await import(
      "@/lib/whatsapp/certification-evidence"
    );
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);

    const demo = await recordCertificationEvidence({
      accountId: account!.id,
      eventType: "outbound_template",
      source: "meta_graph",
      status: "sent",
      providerMessageId: "wamid.FIXTURE_DEMO_SHOULD_NOT_PASS",
      claimLive: true,
      simulated: true,
      detail: { access_token: "EAA_should_redact_completely_here_xxxxx" },
    });
    assert.ok(demo);
    assert.equal(demo!.qualifies_as_live, false);
    assert.equal(JSON.stringify(demo!.detail).includes("EAA_should"), false);

    const fixture = await recordCertificationEvidence({
      accountId: account!.id,
      eventType: "inbound_message",
      source: "meta_webhook",
      status: "received",
      claimLive: true,
      fixture: true,
      providerMessageId: "wamid.FIXTURE_INBOUND",
    });
    assert.equal(fixture?.qualifies_as_live, false);

    const forceDemo = await recordCertificationEvidence({
      accountId: account!.id,
      eventType: "outbound_template",
      source: "meta_graph",
      status: "demo_simulated",
      claimLive: true,
      forceDemo: true,
    });
    assert.equal(forceDemo?.qualifies_as_live, false);
  });

  it("mock provider mode never qualifies as live", async () => {
    process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT = "staging";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    const { recordCertificationEvidence } = await import(
      "@/lib/whatsapp/certification-evidence"
    );
    const row = await recordCertificationEvidence({
      accountId: null,
      eventType: "meta_probe",
      source: "meta_graph",
      status: "ok",
      claimLive: true,
    });
    assert.equal(row?.qualifies_as_live, false);
  });

  it("production environment evidence never qualifies for staging live", async () => {
    process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT = "production";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    const { recordCertificationEvidence, listCertificationEvidence } = await import(
      "@/lib/whatsapp/certification-evidence"
    );
    const row = await recordCertificationEvidence({
      accountId: null,
      eventType: "webhook_verify",
      source: "meta_webhook",
      status: "ok",
      claimLive: true,
      providerMessageId: "wamid.PROD_LEDGER_NOT_FOR_STAGING",
    });
    assert.equal(row?.environment, "production");
    // Production ledger may mark real Meta traffic as live for production Connection Verified.
    // That flag must never leak into staging certification decisions.
    assert.equal(row?.qualifies_as_live, true);

    const stagingLive = await listCertificationEvidence({
      environment: "staging",
      liveOnly: true,
      limit: 100,
    });
    assert.equal(
      stagingLive.some((r) => r.id === row?.id),
      false,
    );
    assert.equal(
      stagingLive.some((r) => r.environment === "production"),
      false,
    );

    const productionLive = await listCertificationEvidence({
      environment: "production",
      liveOnly: true,
      limit: 100,
    });
    assert.equal(
      productionLive.some((r) => r.id === row?.id),
      true,
    );
  });

  it("staging live claim records qualifies_as_live when not simulated", async () => {
    process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT = "staging";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    const { recordCertificationEvidence, getTenantEvidenceSummary } = await import(
      "@/lib/whatsapp/certification-evidence"
    );
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);

    const probe = await recordCertificationEvidence({
      accountId: account!.id,
      wabaId: "waba_test_1",
      phoneNumberId: "phone_test_1",
      eventType: "meta_probe",
      source: "meta_graph",
      status: "ok",
      claimLive: true,
    });
    assert.equal(probe?.qualifies_as_live, true);

    const hook = await recordCertificationEvidence({
      accountId: null,
      eventType: "webhook_verify",
      source: "meta_webhook",
      status: "ok",
      claimLive: true,
    });
    assert.equal(hook?.qualifies_as_live, true);

    const out = await recordCertificationEvidence({
      accountId: account!.id,
      wabaId: "waba_test_1",
      eventType: "outbound_template",
      source: "meta_graph",
      status: "sent",
      providerMessageId: "wamid.ABCDEFGHIJKLMNOPQRSTUVWX",
      claimLive: true,
      detail: { to: "919876543210", template_name: "visit_reminder" },
    });
    assert.equal(out?.qualifies_as_live, true);
    assert.ok(out?.provider_message_id_sanitized);
    assert.equal(out!.provider_message_id_sanitized!.includes("ABCDEFGHIJKLMNOPQRSTUVWX"), false);
    assert.equal(JSON.stringify(out!.detail).includes("9876543210"), false);

    const inbound = await recordCertificationEvidence({
      accountId: account!.id,
      eventType: "inbound_message",
      source: "meta_webhook",
      status: "received",
      providerMessageId: "wamid.INBOUND1234567890ABCDEF",
      claimLive: true,
      detail: { from: "919999888877" },
    });
    assert.equal(inbound?.qualifies_as_live, true);

    const summary = await getTenantEvidenceSummary(account!.id, "staging");
    assert.equal(summary.meta_probe_ok, true);
    assert.equal(summary.webhook_verified, true);
    assert.equal(summary.outbound_template, true);
    assert.equal(summary.inbound_message, true);
    assert.equal(summary.live_certified_by_evidence, true);
    assert.equal(summary.connection_verified_by_evidence, true);
  });

  it("sendWhatsAppTemplate demo path does not create live evidence", async () => {
    process.env.WHATSAPP_CERTIFICATION_ENVIRONMENT = "staging";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);
    const before = await sqlOne<{ n: number }>(
      `select count(*)::int as n from wa_certification_evidence
       where account_id=$1 and qualifies_as_live=true and event_type='outbound_template'`,
      [account!.id],
    );
    const { sendWhatsAppTemplate } = await import("@/lib/whatsapp/cloud-api");
    const result = await sendWhatsAppTemplate({
      accountId: account!.id,
      toWaId: "910000041111",
      templateName: "visit_reminder",
      languageCode: "en",
      forceDemo: true,
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.simulated, true);
    const after = await sqlOne<{ n: number }>(
      `select count(*)::int as n from wa_certification_evidence
       where account_id=$1 and qualifies_as_live=true and event_type='outbound_template'`,
      [account!.id],
    );
    assert.equal(Number(after?.n ?? 0), Number(before?.n ?? 0));
  });
});
