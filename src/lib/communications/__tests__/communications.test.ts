import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { before, describe, it } from "node:test";
import { previewAudience } from "@/lib/communications/audience";
import { dispatchQueuedCampaign, estimateMessageCost } from "@/lib/communications/dispatch";
import { applyProviderEvent } from "@/lib/communications/events";
import { planLeadWelcome } from "@/lib/communications/journey";
import { verifyMetaWebhookSignature } from "@/lib/communications/meta-signature";
import { insertPriceVersion } from "@/lib/communications/pricing";
import { sendEmailMessage, sendSmsMessage } from "@/lib/communications/providers";
import { isWithinQuietHours, normalizeClock, quoteUsage, smsSegments } from "@/lib/communications/sms";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { reclaimInterruptedMessageSends } from "@/lib/communications/reclaim";
import { adjustWallet, getWallet } from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";

describe("communication pricing and policy", () => {
  it("counts SMS segments for GSM-7 and Unicode", () => {
    assert.deepEqual(smsSegments("Hello"), { encoding: "gsm7", segments: 1, units: 5 });
    assert.equal(smsSegments("a".repeat(161)).segments, 2);
    assert.equal(smsSegments("a".repeat(161)).encoding, "gsm7");
    assert.equal(smsSegments("नमस्ते").encoding, "ucs2");
    assert.equal(smsSegments("€").units, 2);
    assert.equal(smsSegments("").segments, 0);
  });

  it("quotes provider cost, markup, and tax in paise", () => {
    assert.deepEqual(
      quoteUsage({ providerPaisePerUnit: 15, markupPaisePerUnit: 5, taxBps: 1800, units: 1 }),
      { providerPaise: 15, markupPaise: 5, taxPaise: 4, totalPaise: 24 },
    );
  });

  it("treats overnight quiet hours in the dealer timezone", () => {
    const quiet = { start: "21:00", end: "09:00", timeZone: "Asia/Kolkata" };
    assert.equal(isWithinQuietHours(new Date("2026-01-01T18:30:00Z"), quiet), true);
    assert.equal(isWithinQuietHours(new Date("2026-01-01T06:30:00Z"), quiet), false);
    assert.equal(normalizeClock("09:00:00"), "09:00");
    assert.equal(normalizeClock("bad"), "");
  });

  it("verifies Meta webhook signatures", () => {
    const body = "{\"ok\":true}";
    const secret = "app-secret";
    const signature =
      "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
    assert.equal(verifyMetaWebhookSignature(body, signature, secret), true);
    assert.equal(verifyMetaWebhookSignature(body, signature, "other"), false);
    assert.equal(verifyMetaWebhookSignature(body, null, secret), false);
  });

  it("does not send a welcome journey without channel consent", () => {
    const steps = planLeadWelcome({
      smsConsent: false,
      emailConsent: false,
      whatsappConsent: false,
      status: "new",
    });
    assert.equal(steps[0].action, "skip");
    assert.equal(steps.at(-1)?.action, "create_callback_task");
    const converted = planLeadWelcome({
      smsConsent: true,
      emailConsent: false,
      whatsappConsent: false,
      status: "converted",
    });
    assert.equal(converted[0].action, "send_sms");
    assert.equal(
      converted.some((step) => step.action === "create_callback_task"),
      false,
    );
  });

  it("refuses live SMS without a DLT template and does not pretend SES delivered", async () => {
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    const previousKey = process.env.MSG91_AUTH_KEY;
    const previousSender = process.env.MSG91_SENDER_ID;
    const previousTemplate = process.env.MSG91_TEMPLATE_ID;
    const previousFrom = process.env.SES_FROM_EMAIL;
    const previousAccess = process.env.AWS_ACCESS_KEY_ID;
    const previousSecret = process.env.AWS_SECRET_ACCESS_KEY;
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    process.env.MSG91_AUTH_KEY = "test-key";
    process.env.MSG91_SENDER_ID = "SBLTST";
    delete process.env.MSG91_TEMPLATE_ID;
    process.env.SES_FROM_EMAIL = "news@example.com";
    process.env.AWS_ACCESS_KEY_ID = "AKIATEST";
    process.env.AWS_SECRET_ACCESS_KEY = "secret-test-value";
    try {
      const sms = await sendSmsMessage({ to: "919999999999", body: "Hello", idempotencyKey: "sms-1" });
      assert.equal(sms.ok, false);
      assert.equal(sms.simulated, false);
      assert.equal(sms.error, "msg91_dlt_template_required");
      const email = await sendEmailMessage({
        to: "lead@example.com",
        body: "Hello",
        subject: "Hello",
        idempotencyKey: "email-1",
      });
      assert.equal(email.ok, false);
      assert.equal(email.simulated, false);
      assert.ok(email.error);
      assert.notEqual(email.error, "ses_live_not_enabled");
    } finally {
      process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
      if (previousKey == null) delete process.env.MSG91_AUTH_KEY;
      else process.env.MSG91_AUTH_KEY = previousKey;
      if (previousSender == null) delete process.env.MSG91_SENDER_ID;
      else process.env.MSG91_SENDER_ID = previousSender;
      if (previousTemplate == null) delete process.env.MSG91_TEMPLATE_ID;
      else process.env.MSG91_TEMPLATE_ID = previousTemplate;
      if (previousFrom == null) delete process.env.SES_FROM_EMAIL;
      else process.env.SES_FROM_EMAIL = previousFrom;
      if (previousAccess == null) delete process.env.AWS_ACCESS_KEY_ID;
      else process.env.AWS_ACCESS_KEY_ID = previousAccess;
      if (previousSecret == null) delete process.env.AWS_SECRET_ACCESS_KEY;
      else process.env.AWS_SECRET_ACCESS_KEY = previousSecret;
    }
  });
});

describe("communication wallet, dispatch, and webhooks", () => {
  let accountId: string;
  let otherAccountId: string;

  before(async () => {
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    await ensureSeeded();
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    const other = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'nestfind'`,
    );
    assert.ok(account && other);
    accountId = account.id;
    otherAccountId = other.id;
  });

  async function lead(target: string, mobile: string, smsConsent: boolean) {
    return sqlOne<{ id: string }>(
      `insert into leads (account_id, name, mobile, sms_consent, preferred_location)
       values ($1, 'Campaign Lead', $2, $3, $4)
       returning id`,
      [target, mobile, smsConsent, `loc-${mobile}`],
    );
  }

  async function campaign(target: string, body = "Hello {{name}}") {
    return sqlOne<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, campaign_key, channel, status, message_body, scheduled_at, started_at
       ) values ($1, 'SMS blast', 'sms', $2, 'sms', 'sending', $3, now(), now())
       returning id`,
      [target, `sms_${Date.now()}_${Math.random().toString(36).slice(2)}`, body],
    );
  }

  it("keeps an immutable wallet and blocks a negative balance", async () => {
    const first = await adjustWallet({
      accountId,
      amountPaise: 5000,
      idempotencyKey: "wallet-credit-1",
      reason: "test credit",
    });
    const second = await adjustWallet({
      accountId,
      amountPaise: 5000,
      idempotencyKey: "wallet-credit-1",
      reason: "test credit",
    });
    assert.equal(first.ok && second.ok && second.duplicate, true);
    assert.equal(first.balancePaise, second.balancePaise);
    const debit = await adjustWallet({
      accountId,
      amountPaise: -1_000_000,
      idempotencyKey: "wallet-debit-too-much",
      reason: "too much",
    });
    assert.equal(debit.ok, false);
    const wallet = await getWallet(accountId);
    assert.equal(wallet.balancePaise, first.balancePaise);
    const other = await getWallet(otherAccountId);
    assert.equal(other.balancePaise, 0);
  });

  it("accepts a consented SMS in mock mode without marking it delivered", async () => {
    const person = await lead(accountId, "919111000001", true);
    const created = await campaign(accountId);
    assert.ok(person && created);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'Meera', '919111000001', 'queued')`,
      [accountId, created.id, person.id],
    );
    const before = await getWallet(accountId);
    const result = await dispatchQueuedCampaign(accountId, created.id);
    assert.equal(result.accepted, 1);
    const message = await sqlOne<{
      status: string;
      simulated: boolean;
      provider_message_id: string;
      billing_state: string | null;
      delivery_state: string | null;
    }>(
      `select status, simulated, provider_message_id, billing_state, delivery_state
       from campaign_messages where campaign_id = $1`,
      [created.id],
    );
    assert.equal(message?.status, "accepted");
    assert.equal(message?.simulated, true);
    assert.equal(message?.delivery_state, "simulated");
    assert.equal(message?.billing_state, "not_billable");
    assert.notEqual(message?.status, "delivered");
    const after = await getWallet(accountId);
    // Simulated / mock acceptance must never debit a real wallet.
    assert.equal(after.balancePaise, before.balancePaise);
    const usage = await sqlOne<{ c: number }>(
      `select count(*)::int as c from communication_usage where campaign_id = $1`,
      [created.id],
    );
    assert.equal(usage?.c, 0);
    const repeat = await dispatchQueuedCampaign(accountId, created.id);
    assert.equal(repeat.accepted, 0);
    const afterRepeat = await getWallet(accountId);
    assert.equal(afterRepeat.balancePaise, after.balancePaise);

    const delivered = await applyProviderEvent({
      provider: "msg91",
      externalEventId: "evt-delivered-1",
      providerMessageId: message!.provider_message_id,
      status: "delivered",
    });
    const duplicate = await applyProviderEvent({
      provider: "msg91",
      externalEventId: "evt-delivered-1",
      providerMessageId: message!.provider_message_id,
      status: "delivered",
    });
    assert.equal("applied" in delivered && delivered.applied, "delivered");
    assert.equal(duplicate.duplicate, true);
    const updated = await sqlOne<{ status: string }>(
      `select status from campaign_messages where campaign_id = $1`,
      [created.id],
    );
    assert.equal(updated?.status, "delivered");
  });

  it("skips missing consent and does not spend another tenant's wallet", async () => {
    const person = await lead(accountId, "919111000002", false);
    const created = await campaign(accountId);
    assert.ok(person && created);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'No Consent', '919111000002', 'queued')`,
      [accountId, created.id, person.id],
    );
    const before = await getWallet(accountId);
    const result = await dispatchQueuedCampaign(accountId, created.id);
    assert.equal(result.skipped, 1);
    assert.equal(result.accepted, 0);
    const after = await getWallet(accountId);
    assert.equal(after.balancePaise, before.balancePaise);
    const other = await getWallet(otherAccountId);
    assert.equal(other.balancePaise, 0);
  });

  it("leaves recipients queued when the wallet cannot cover the message", async () => {
    const person = await lead(otherAccountId, "919111000003", true);
    const created = await campaign(otherAccountId);
    assert.ok(person && created);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'Blocked', '919111000003', 'queued')`,
      [otherAccountId, created.id, person.id],
    );
    const result = await dispatchQueuedCampaign(otherAccountId, created.id);
    assert.equal(result.blocked, true);
    const row = await sqlOne<{ status: string }>(
      `select status from campaign_audience where campaign_id = $1`,
      [created.id],
    );
    assert.equal(row?.status, "queued");
    assert.equal((await getWallet(otherAccountId)).balancePaise, 0);
  });

  it("does not preview another tenant's leads", async () => {
    const preview = await previewAudience(accountId, "sms", {
      match: "and",
      rules: [{ field: "location", op: "eq", value: "loc-919111000003" }],
    });
    assert.equal(preview.matched, 0);
    const own = await previewAudience(otherAccountId, "sms", {
      match: "and",
      rules: [{ field: "location", op: "eq", value: "loc-919111000003" }],
    });
    assert.equal(own.eligible, 1);
  });

  it("uses the newest pricing row", async () => {
    const version = await insertPriceVersion({
      channel: "sms",
      category: "promotional",
      destination: "IN",
      providerPaise: 100,
      markupPaise: 0,
      taxBps: 0,
      unitLabel: "segment",
    });
    await sql(
      `update provider_pricing set effective_from = now() where id = $1`,
      [version?.id],
    );
    const estimate = await estimateMessageCost({ channel: "sms", body: "Hello", recipients: 1 });
    assert.equal(estimate.totalPaise, 100);
  });

  it("requires explicit WhatsApp opt-in for promotional eligibility", async () => {
    const person = await lead(accountId, "919111000005", false);
    assert.ok(person);
    await sql(`update leads set whatsapp_consent = null, consent = true where id = $1`, [
      person.id,
    ]);
    assert.equal(
      await hasPromotionalChannelConsent({
        accountId,
        channel: "whatsapp",
        leadId: person.id,
        phone: "919111000005",
      }),
      false,
    );
    await sql(`update leads set whatsapp_consent = true where id = $1`, [person.id]);
    assert.equal(
      await hasPromotionalChannelConsent({
        accountId,
        channel: "whatsapp",
        leadId: person.id,
        phone: "919111000005",
      }),
      true,
    );
  });

  it("simulates WhatsApp without billing and does not treat demo acceptance as delivery", async () => {
    const person = await lead(accountId, "919111000006", false);
    assert.ok(person);
    await sql(`update leads set whatsapp_consent = true where id = $1`, [person.id]);
    const created = await sqlOne<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, campaign_key, channel, status, message_body, scheduled_at, started_at
       ) values ($1, 'WA blast', 'whatsapp', $2, 'whatsapp', 'sending', 'Hi {{name}}', now(), now())
       returning id`,
      [accountId, `wa_${Date.now()}_${Math.random().toString(36).slice(2)}`],
    );
    assert.ok(created);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'WA Lead', '919111000006', 'queued')`,
      [accountId, created.id, person.id],
    );
    const before = await getWallet(accountId);
    const result = await processWhatsAppCampaignQueue({
      accountId,
      campaignId: created.id,
    });
    assert.equal(result.demo + result.sent, 1);
    const message = await sqlOne<{ status: string; simulated: boolean }>(
      `select status, simulated from campaign_messages where campaign_id = $1`,
      [created.id],
    );
    assert.equal(message?.status, "accepted");
    assert.equal(message?.simulated, true);
    assert.notEqual(message?.status, "delivered");
    const after = await getWallet(accountId);
    assert.equal(after.balancePaise, before.balancePaise);
  });

  it("reclaims stale calling message rows as reconcile", async () => {
    const created = await campaign(accountId, "reconcile body");
    assert.ok(created);
    await sql(
      `insert into campaign_messages (
         account_id, campaign_id, channel, idempotency_key, provider, status, cost_paise, units, updated_at
       ) values ($1,$2,'sms',$3,'msg91','calling',24,1, now() - interval '30 minutes')`,
      [accountId, created.id, `stale:${created.id}`],
    );
    const result = await reclaimInterruptedMessageSends(15);
    assert.ok(result.reclaimed >= 1);
    const row = await sqlOne<{ status: string }>(
      `select status from campaign_messages where idempotency_key = $1`,
      [`stale:${created.id}`],
    );
    assert.equal(row?.status, "reconcile");
  });

  it("does not dispatch a paused campaign", async () => {
    const person = await lead(accountId, "919111000004", true);
    const created = await campaign(accountId);
    assert.ok(person && created);
    await sql(`update marketing_campaigns set status = 'paused' where id = $1`, [created.id]);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'Paused', '919111000004', 'queued')`,
      [accountId, created.id, person.id],
    );
    const before = await getWallet(accountId);
    const result = await dispatchQueuedCampaign(accountId, created.id);
    assert.equal("deferred" in result && result.deferred, true);
    assert.equal((await getWallet(accountId)).balancePaise, before.balancePaise);
  });
});
