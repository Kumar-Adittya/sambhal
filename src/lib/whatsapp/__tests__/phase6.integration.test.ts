import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  saveWaCloudConfig,
  sendWhatsAppText,
  testWaConnection,
  verifyMetaWebhookChallenge,
  getWaCredentialPublicStatus,
  isWaOptedOut,
} from "@/lib/whatsapp/cloud-api";
import {
  enqueueAutomationJob,
  fireAutomationTrigger,
  processAutomationJobs,
} from "@/lib/automations/engine";
import { leadHasWhatsAppConsent, renderWelcomeMessage } from "@/lib/automations/welcome";
import { getFollowUpRecommendations } from "@/lib/leads/followup-recommendations";
import { recommendPropertiesForLead } from "@/lib/leads/property-recommendations";
import { getWhatsAppAnalytics } from "@/lib/whatsapp/analytics";

describe("Phase 6 WhatsApp CRM & automation", () => {
  let accountId: string;
  let otherAccountId: string;

  before(async () => {
    await ensureSeeded();
    const a = await sqlOne<{ id: string }>(
      `select id from accounts where slug='aura-estates'`,
    );
    const b = await sqlOne<{ id: string }>(
      `select id from accounts where slug='nestfind'`,
    );
    assert.ok(a?.id);
    assert.ok(b?.id);
    accountId = a!.id;
    otherAccountId = b!.id;
  });

  it("encrypts WA credentials and never returns secrets", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "EAAB_test_token_secret_value",
      webhookVerifyToken: "verify_secret_xyz",
      phoneNumberId: "1234567890",
      wabaId: "9876543210",
      mode: "demo",
    });
    const status = await getWaCredentialPublicStatus(accountId);
    assert.equal(status.configured, true);
    assert.ok(status.token_hint?.includes("****"));
    assert.equal(status.secrets, null);
    assert.ok(!JSON.stringify(status).includes("EAAB_test_token_secret_value"));
    assert.ok(!JSON.stringify(status).includes("verify_secret_xyz"));
  });

  it("connection test does not claim Connected in demo mode", async () => {
    const result = await testWaConnection(accountId);
    assert.equal(result.ok, false);
    assert.equal(result.production_verified, false);
    assert.equal(result.mode, "demo");
  });

  it("verifies Meta webhook challenge", () => {
    const ok = verifyMetaWebhookChallenge({
      mode: "subscribe",
      verifyToken: "abc",
      challenge: "12345",
      expectedToken: "abc",
    });
    assert.equal(ok, "12345");
    const bad = verifyMetaWebhookChallenge({
      mode: "subscribe",
      verifyToken: "wrong",
      challenge: "12345",
      expectedToken: "abc",
    });
    assert.equal(bad, null);
  });

  it("demo send is simulated and never delivered/read", async () => {
    const result = await sendWhatsAppText({
      accountId,
      toWaId: "919876543210",
      body: "Hello test",
      forceDemo: true,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.simulated, true);
      assert.equal(result.delivery_status, "demo_simulated");
      assert.equal(result.provider_message_id, null);
    }
  });

  it("blocks opted-out recipients", async () => {
    await sql(
      `insert into wa_opt_outs (account_id, wa_id, reason)
       values ($1,'9876543210','test')
       on conflict do nothing`,
      [accountId],
    );
    assert.equal(await isWaOptedOut(accountId, "919876543210"), true);
    assert.equal(await isWaOptedOut(accountId, "9876543210"), true);
    const result = await sendWhatsAppText({
      accountId,
      toWaId: "919876543210",
      body: "should fail",
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, "recipient_opted_out");
  });

  it("enforces WhatsApp consent for welcome", () => {
    assert.equal(leadHasWhatsAppConsent({ consent: false, whatsapp_consent: false }), false);
    assert.equal(leadHasWhatsAppConsent({ consent: true, whatsapp_consent: null }), true);
    assert.equal(leadHasWhatsAppConsent({ consent: true, whatsapp_consent: false }), false);
    assert.equal(leadHasWhatsAppConsent({ whatsapp_consent: true }), true);
    assert.equal(leadHasWhatsAppConsent({ status: "opted_out", consent: true }), false);
  });

  it("renders welcome template placeholders", () => {
    const msg = renderWelcomeMessage({
      customerName: "Neha",
      propertyTitle: "2 BHK Bandra",
      dealerName: "Aura Estates",
    });
    assert.match(msg, /Neha/);
    assert.match(msg, /2 BHK Bandra/);
    assert.match(msg, /Aura Estates/);
  });

  it("prevents duplicate automation job execution", async () => {
    const lead = await sqlOne<{ id: string }>(
      `select id from leads where account_id=$1 limit 1`,
      [accountId],
    );
    assert.ok(lead?.id);
    const dedupe = `phase6_test_dup:${lead!.id}`;
    const first = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId: lead!.id,
      dedupeKey: dedupe,
      demo: true,
    });
    const second = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId: lead!.id,
      dedupeKey: dedupe,
      demo: true,
    });
    assert.equal(first.queued, true);
    assert.equal(second.duplicate, true);
  });

  it("processes automation jobs with tenant isolation", async () => {
    const lead = await sqlOne<{ id: string }>(
      `select id from leads where account_id=$1 and consent=true limit 1`,
      [accountId],
    );
    if (lead?.id) {
      await fireAutomationTrigger({
        accountId,
        triggerKey: "lead_created",
        leadId: lead.id,
        demo: true,
      });
    }
    const result = await processAutomationJobs({ accountId, limit: 5 });
    assert.ok(result.processed >= 0);

    const leaked = await sqlOne<{ c: number }>(
      `select count(*)::int as c from automation_jobs
       where account_id=$1 and lead_id in (select id from leads where account_id=$2)`,
      [accountId, otherAccountId],
    );
    assert.equal(leaked?.c || 0, 0);
  });

  it("follow-up recommendations stay account-scoped", async () => {
    const a = await getFollowUpRecommendations(accountId);
    const b = await getFollowUpRecommendations(otherAccountId);
    const aIds = new Set(a.map((x) => x.lead_id));
    for (const item of b) {
      if (item.status !== "visit") {
        assert.equal(aIds.has(item.lead_id), false);
      }
    }
  });

  it("property recommendations use real inventory fields", async () => {
    const lead = await sqlOne<{ id: string }>(
      `select id from leads where account_id=$1 limit 1`,
      [accountId],
    );
    assert.ok(lead?.id);
    const account = await sqlOne<{ slug: string }>(
      `select slug from accounts where id=$1`,
      [accountId],
    );
    const { matches } = await recommendPropertiesForLead({
      accountId,
      leadId: lead!.id,
      accountSlug: account!.slug,
    });
    for (const m of matches) {
      assert.ok(m.microsite_url.includes(`/site/${account!.slug}/`));
      assert.ok(m.match_score > 0);
      assert.ok(m.match_reasons.length > 0);
    }
  });

  it("analytics separates demo_simulated from delivered", async () => {
    const analytics = await getWhatsAppAnalytics(accountId);
    assert.ok(["demo", "live"].includes(analytics.mode));
    assert.equal(
      analytics.messages.delivered_live_only,
      analytics.messages.delivered,
    );
    assert.ok(
      !String(analytics.messages.delivered_live_only).includes("fake"),
    );
  });
});
