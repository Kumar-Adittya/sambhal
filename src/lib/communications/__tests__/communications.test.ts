import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { before, describe, it } from "node:test";
import { previewAudience } from "@/lib/communications/audience";
import { dispatchQueuedCampaign, estimateMessageCost } from "@/lib/communications/dispatch";
import { applyProviderEvent } from "@/lib/communications/events";
import {
  journeyWouldMessageCustomer,
  planCommunicationJourney,
  planLeadWelcome,
  summarizeJourneySteps,
} from "@/lib/communications/journey";
import { webhookSecretMatches, verifyMetaWebhookSignature } from "@/lib/communications/meta-signature";
import { insertPriceVersion } from "@/lib/communications/pricing";
import { sendEmailMessage, sendSmsMessage } from "@/lib/communications/providers";
import { isWithinQuietHours, normalizeClock, quoteUsage, smsSegments } from "@/lib/communications/sms";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { reclaimInterruptedMessageSends } from "@/lib/communications/reclaim";
import {
  stagingMaxBatch,
  stagingRecipientBlocked,
} from "@/lib/communications/staging-controls";
import {
  isCommunicationsWalletTopupEnabled,
  validateCommunicationsEnvironment,
} from "@/lib/communications/env";
import {
  createWalletTopupOrder,
  creditWalletFromRazorpayWebhook,
} from "@/lib/communications/wallet-topup";
import {
  adjustWallet,
  getWallet,
  getWalletSummary,
  listWalletTransactions,
} from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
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

  it("plans Phase 11 event journeys without side effects", () => {
    const visit = planCommunicationJourney({
      trigger: "site_visit_completed",
      status: "new",
      whatsappConsent: true,
      smsConsent: false,
      emailConsent: false,
    });
    assert.equal(visit[0].action, "send_whatsapp_template");
    assert.ok(visit.some((s) => s.action === "create_callback_task"));
    assert.equal(journeyWouldMessageCustomer(visit), true);

    const optedOut = planCommunicationJourney({
      trigger: "price_reduction",
      status: "opted_out",
      whatsappConsent: true,
      smsConsent: true,
      emailConsent: true,
    });
    assert.equal(optedOut[0].action, "skip");
    assert.equal(journeyWouldMessageCustomer(optedOut), false);

    const reply = planCommunicationJourney({
      trigger: "campaign_reply_received",
      status: "new",
      whatsappConsent: false,
      smsConsent: false,
      emailConsent: false,
    });
    assert.ok(reply.some((s) => s.action === "notify_sales_rep"));
    assert.ok(summarizeJourneySteps(reply).length >= 2);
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
  let adminUserId: string | null;

  before(async () => {
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    await ensureSeeded();
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    const other = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'nestfind'`,
    );
    const admin = await sqlOne<{ id: string }>(
      `select id from portal_users where role = 'super_admin' limit 1`,
    );
    assert.ok(account && other);
    accountId = account.id;
    otherAccountId = other.id;
    adminUserId = admin?.id ?? null;

    // Voice demo seed credits demo tenants (e.g. 50_000 paise). Isolation and
    // insufficient-funds cases require the counterparty wallet to start at zero
    // without changing wallet accounting rules.
    const otherWallet = await getWallet(otherAccountId);
    if (otherWallet.balancePaise > 0) {
      const reset = await adjustWallet({
        accountId: otherAccountId,
        amountPaise: -otherWallet.balancePaise,
        idempotencyKey: `comms_test_reset_other_${otherAccountId}`,
        reason: "communications test isolation reset",
        actorUserId: adminUserId,
      });
      assert.equal(reset.ok, true);
      assert.equal((await getWallet(otherAccountId)).balancePaise, 0);
    }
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
    await sql(
      `insert into wa_message_templates
         (account_id, name, language, category, status, body_preview, variables, components, synced_at, updated_at)
       values ($1,'hello_world','en','utility','approved','Hello {{1}}','["1"]'::jsonb,
               '[{"type":"BODY","text":"Hello {{1}}"}]'::jsonb, now(), now())
       on conflict (account_id, name, language) do update set status='approved', updated_at=now()`,
      [accountId],
    );
    const created = await sqlOne<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, campaign_key, channel, status, message_body,
         meta_template_name, meta_template_language, scheduled_at, started_at
       ) values ($1, 'WA blast', 'whatsapp', $2, 'whatsapp', 'sending', 'Hi {{name}}',
                 'hello_world', 'en', now(), now())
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

  it("does not dispatch a cancelled campaign", async () => {
    const person = await lead(accountId, "919111000014", true);
    const created = await campaign(accountId);
    assert.ok(person && created);
    await sql(`update marketing_campaigns set status = 'cancelled' where id = $1`, [created.id]);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
       values ($1, $2, $3, 'Cancelled', '919111000014', 'queued')`,
      [accountId, created.id, person.id],
    );
    const before = await getWallet(accountId);
    const result = await dispatchQueuedCampaign(accountId, created.id);
    assert.equal("deferred" in result && result.deferred, true);
    assert.equal("reason" in result && result.reason, "cancelled");
    assert.equal((await getWallet(accountId)).balancePaise, before.balancePaise);
  });

  it("honours independent channel kill switches", async () => {
    const previous = process.env.COMMUNICATIONS_ENABLED_CHANNELS;
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    process.env.COMMUNICATIONS_ENABLED_CHANNELS = "email,whatsapp";
    try {
      const person = await lead(accountId, "919111000015", true);
      const created = await campaign(accountId);
      assert.ok(person && created);
      await sql(
        `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
         values ($1, $2, $3, 'Kill', '919111000015', 'queued')`,
        [accountId, created.id, person.id],
      );
      const before = await getWallet(accountId);
      const result = await dispatchQueuedCampaign(accountId, created.id);
      assert.equal("deferred" in result && result.deferred, true);
      assert.equal("reason" in result && result.reason, "channel_disabled");
      assert.equal((await getWallet(accountId)).balancePaise, before.balancePaise);
      const wa = await processWhatsAppCampaignQueue({ accountId });
      assert.equal("channel_disabled" in wa && wa.channel_disabled, false);
      process.env.COMMUNICATIONS_ENABLED_CHANNELS = "sms,email";
      const waOff = await processWhatsAppCampaignQueue({ accountId });
      assert.equal("channel_disabled" in waOff && waOff.channel_disabled, true);

      // Live/staging fail-closed: empty enabled list disables all dispatch.
      process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
      delete process.env.COMMUNICATIONS_ENABLED_CHANNELS;
      const emptyLive = await dispatchQueuedCampaign(accountId, created.id);
      assert.equal("deferred" in emptyLive && emptyLive.deferred, true);
      assert.equal("reason" in emptyLive && emptyLive.reason, "channel_disabled");
      process.env.COMMUNICATIONS_ENABLED_CHANNELS = "none";
      const none = await processWhatsAppCampaignQueue({ accountId });
      assert.equal("channel_disabled" in none && none.channel_disabled, true);
    } finally {
      if (previous == null) delete process.env.COMMUNICATIONS_ENABLED_CHANNELS;
      else process.env.COMMUNICATIONS_ENABLED_CHANNELS = previous;
      if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
    }
  });

  it("enforces staging allowlist and max batch", async () => {
    const previousEmails = process.env.COMM_STAGING_ALLOWLIST_EMAILS;
    const previousPhones = process.env.COMM_STAGING_ALLOWLIST_PHONES;
    const previousBatch = process.env.COMM_STAGING_MAX_BATCH;
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    const previousRequire = process.env.COMM_REQUIRE_STAGING_ALLOWLIST;
    process.env.COMM_STAGING_ALLOWLIST_PHONES = "919111000016";
    process.env.COMM_STAGING_MAX_BATCH = "1";
    try {
      assert.equal(stagingMaxBatch(20), 1);
      assert.equal(
        stagingRecipientBlocked({ channel: "sms", phone: "919111000099", email: null }),
        "staging_phone_not_allowlisted",
      );
      assert.equal(
        stagingRecipientBlocked({ channel: "sms", phone: "919111000016", email: null }),
        null,
      );

      // Live/production-like: empty allowlist fails closed.
      delete process.env.COMM_STAGING_ALLOWLIST_EMAILS;
      delete process.env.COMM_STAGING_ALLOWLIST_PHONES;
      delete process.env.COMM_REQUIRE_STAGING_ALLOWLIST;
      process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
      assert.equal(
        stagingRecipientBlocked({ channel: "sms", phone: "919111000016", email: null }),
        "staging_allowlist_required",
      );
      // Local/mock remains open when allowlists unset.
      process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
      assert.equal(
        stagingRecipientBlocked({ channel: "sms", phone: "919111000016", email: null }),
        null,
      );
      // Restore allowlist for dispatch assertions below.
      process.env.COMM_STAGING_ALLOWLIST_PHONES = "919111000016";
      delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      const blockedLead = await lead(accountId, "919111000099", true);
      const allowedLead = await lead(accountId, "919111000016", true);
      const created = await campaign(accountId);
      assert.ok(blockedLead && allowedLead && created);
      await sql(
        `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, status)
         values
           ($1, $2, $3, 'Blocked', '919111000099', 'queued'),
           ($1, $2, $4, 'Allowed', '919111000016', 'queued')`,
        [accountId, created.id, blockedLead.id, allowedLead.id],
      );
      const before = await getWallet(accountId);
      const first = await dispatchQueuedCampaign(accountId, created.id, 20);
      assert.equal(first.processed, 1);
      const second = await dispatchQueuedCampaign(accountId, created.id, 20);
      assert.ok((first.skipped || 0) + (second.skipped || 0) >= 1);
      assert.ok((first.accepted || 0) + (second.accepted || 0) >= 1);
      assert.equal((await getWallet(accountId)).balancePaise, before.balancePaise);
    } finally {
      if (previousEmails == null) delete process.env.COMM_STAGING_ALLOWLIST_EMAILS;
      else process.env.COMM_STAGING_ALLOWLIST_EMAILS = previousEmails;
      if (previousPhones == null) delete process.env.COMM_STAGING_ALLOWLIST_PHONES;
      else process.env.COMM_STAGING_ALLOWLIST_PHONES = previousPhones;
      if (previousBatch == null) delete process.env.COMM_STAGING_MAX_BATCH;
      else process.env.COMM_STAGING_MAX_BATCH = previousBatch;
      if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
      if (previousRequire == null) delete process.env.COMM_REQUIRE_STAGING_ALLOWLIST;
      else process.env.COMM_REQUIRE_STAGING_ALLOWLIST = previousRequire;
    }
  });

  it("authenticates dispatch and provider webhook shared secrets", () => {
    assert.equal(webhookSecretMatches("dispatch-secret-32chars!!!!", "dispatch-secret-32chars!!!!"), true);
    assert.equal(webhookSecretMatches("dispatch-secret-32chars!!!!", "wrong"), false);
    assert.equal(webhookSecretMatches(undefined, "anything"), false);
    assert.equal(webhookSecretMatches("secret", null), false);
  });

  it("rolls back a failed database transaction without committing writes", async () => {
    const marker = `tx_fail_${Date.now()}`;
    await assert.rejects(async () => {
      await withTransaction(async ({ sql: txSql }) => {
        await txSql(
          `insert into wallet_transactions (
             account_id, type, amount_paise, balance_after_paise, idempotency_key, reason
           ) values ($1,'credit',1,1,$2,'tx test')`,
          [accountId, marker],
        );
        throw new Error("forced_db_failure");
      });
    });
    const row = await sqlOne<{ c: number }>(
      `select count(*)::int as c from wallet_transactions where idempotency_key = $1`,
      [marker],
    );
    assert.equal(row?.c, 0);
  });

  it("supports admin credit and debit with immutable ledger and references", async () => {
    const before = await getWallet(accountId);
    const credit = await adjustWallet({
      accountId,
      amountPaise: 2500,
      idempotencyKey: `admin-credit-${Date.now()}`,
      reason: "Pilot grant",
      actorUserId: adminUserId,
      referenceId: "PO-1001",
    });
    assert.equal(credit.ok, true);
    assert.equal(credit.duplicate, false);
    assert.equal(credit.balancePaise, before.balancePaise + 2500);
    const debit = await adjustWallet({
      accountId,
      amountPaise: -500,
      idempotencyKey: `admin-debit-${Date.now()}`,
      reason: "Correction",
      actorUserId: adminUserId,
      referenceId: "TKT-9",
    });
    assert.equal(debit.ok, true);
    assert.equal(debit.balancePaise, before.balancePaise + 2000);
    const rows = await listWalletTransactions(accountId, { limit: 5 });
    assert.ok(rows.some((r) => String(r.reason).includes("[ref:PO-1001]")));
    const summary = await getWalletSummary(accountId);
    assert.ok(summary.creditsIssuedPaise >= 2500);
    assert.equal(summary.fundingSource, "admin_managed");
  });

  it("rejects duplicate admin adjustments and overdrafts", async () => {
    const key = `admin-dup-${Date.now()}`;
    const first = await adjustWallet({
      accountId,
      amountPaise: 100,
      idempotencyKey: key,
      reason: "dup test",
      actorUserId: adminUserId,
    });
    const second = await adjustWallet({
      accountId,
      amountPaise: 100,
      idempotencyKey: key,
      reason: "dup test",
      actorUserId: adminUserId,
    });
    assert.equal(first.ok && second.ok && second.duplicate, true);
    assert.equal(first.balancePaise, second.balancePaise);
    const overdraft = await adjustWallet({
      accountId: otherAccountId,
      amountPaise: -1,
      idempotencyKey: `admin-over-${Date.now()}`,
      reason: "should fail",
      actorUserId: adminUserId,
    });
    assert.equal(overdraft.ok, false);
  });

  it("applies sequential admin credits under wallet lock semantics", async () => {
    // True cross-connection concurrency is enforced in Postgres via FOR UPDATE.
    // PGlite (local test DB) does not safely parallelize overlapping writers, so
    // we verify two unique adjustments both land and sum on the ledger.
    const start = await getWallet(accountId);
    const stamp = Date.now();
    const a = await adjustWallet({
      accountId,
      amountPaise: 111,
      idempotencyKey: `concurrent-a-${stamp}`,
      reason: "concurrent a",
      actorUserId: adminUserId,
    });
    const b = await adjustWallet({
      accountId,
      amountPaise: 222,
      idempotencyKey: `concurrent-b-${stamp}`,
      reason: "concurrent b",
      actorUserId: adminUserId,
    });
    assert.equal(a.ok && b.ok, true);
    const end = await getWallet(accountId);
    assert.equal(end.balancePaise, start.balancePaise + 333);
    const keyed = await sqlOne<{ c: number }>(
      `select count(*)::int as c from wallet_transactions
       where account_id = $1 and idempotency_key in ($2, $3)`,
      [accountId, `concurrent-a-${stamp}`, `concurrent-b-${stamp}`],
    );
    assert.equal(keyed?.c, 2);
  });

  it("keeps Razorpay wallet top-up disabled by default", async () => {
    const previous = process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    try {
      assert.equal(isCommunicationsWalletTopupEnabled(), false);
      const created = await createWalletTopupOrder({
        accountId,
        amountInr: 500,
      });
      assert.equal(created.ok, false);
      assert.equal("disabled" in created && created.disabled, true);
    } finally {
      if (previous == null) delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
      else process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED = previous;
    }
  });

  it("isolates wallet summaries and ledgers by account_id", async () => {
    const marker = `iso_${Date.now()}`;
    await adjustWallet({
      accountId,
      amountPaise: 77,
      idempotencyKey: marker,
      reason: "isolation credit",
      actorUserId: adminUserId,
    });
    const own = await listWalletTransactions(accountId, { limit: 100 });
    const other = await listWalletTransactions(otherAccountId, { limit: 100 });
    assert.ok(own.some((r) => String(r.reason).includes("isolation credit")));
    assert.equal(
      other.some((r) => String(r.reason).includes("isolation credit")),
      false,
    );
    const ownSummary = await getWalletSummary(accountId);
    const otherSummary = await getWalletSummary(otherAccountId);
    assert.notEqual(ownSummary.balancePaise, otherSummary.balancePaise);
  });

  it("writes audit detail with actor, reason, reference, and balances", async () => {
    const key = `audit_${Date.now()}`;
    const before = await getWallet(accountId);
    const result = await adjustWallet({
      accountId,
      amountPaise: 150,
      idempotencyKey: key,
      reason: "Audit trail grant",
      actorUserId: adminUserId,
      referenceId: "REF-AUDIT-1",
    });
    assert.equal(result.ok, true);
    const audit = await sqlOne<{
      actor_user_id: string | null;
      detail: Record<string, unknown> | string;
      created_at: string;
    }>(
      `select actor_user_id, detail, created_at from privacy_audit_logs
       where account_id = $1 and action = 'wallet_adjusted'
       order by created_at desc limit 1`,
      [accountId],
    );
    assert.ok(audit);
    assert.equal(audit!.actor_user_id, adminUserId);
    assert.ok(audit!.created_at);
    const detail =
      typeof audit!.detail === "string" ? JSON.parse(audit!.detail) : audit!.detail;
    assert.equal(detail.previous_balance_paise, before.balancePaise);
    assert.equal(detail.balance_after_paise, before.balancePaise + 150);
    assert.equal(detail.reference_id, "REF-AUDIT-1");
    assert.ok(String(detail.reason).includes("Audit trail grant"));
    assert.equal(detail.creates_payment_receipt, false);
  });

  it("does not credit communications wallet from Razorpay webhook when top-up is disabled", async () => {
    const previous = process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    const before = await getWallet(accountId);
    try {
      const result = await creditWalletFromRazorpayWebhook({
        orderId: "order_nonexistent_disabled",
        paymentId: "pay_disabled",
      });
      assert.equal(result.ok, false);
      assert.equal("disabled" in result && result.disabled, true);
      assert.equal((await getWallet(accountId)).balancePaise, before.balancePaise);
    } finally {
      if (previous == null) delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
      else process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED = previous;
    }
  });

  it("does not require Razorpay keys for communications env when top-up is deferred", () => {
    const previousTopup = process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    try {
      const result = validateCommunicationsEnvironment({ channels: [] });
      assert.equal(
        result.checks.some((c) => c.name.startsWith("RAZORPAY_")),
        false,
      );
    } finally {
      if (previousTopup == null) delete process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED;
      else process.env.COMMUNICATIONS_WALLET_TOPUP_ENABLED = previousTopup;
      if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
    }
  });

  it("has no application API that updates or deletes wallet ledger rows", async () => {
    const key = `immutable_${Date.now()}`;
    await adjustWallet({
      accountId,
      amountPaise: 50,
      idempotencyKey: key,
      reason: "immutability probe",
      actorUserId: adminUserId,
    });
    const before = await sqlOne<{ c: number; amount: number }>(
      `select count(*)::int as c, coalesce(sum(amount_paise),0)::int as amount
       from wallet_transactions where account_id = $1 and idempotency_key = $2`,
      [accountId, key],
    );
    assert.equal(before?.c, 1);
    // Re-apply same key must not rewrite the ledger row amount.
    const dup = await adjustWallet({
      accountId,
      amountPaise: 9999,
      idempotencyKey: key,
      reason: "immutability probe rewrite attempt",
      actorUserId: adminUserId,
    });
    assert.equal(dup.ok && dup.duplicate, true);
    const after = await sqlOne<{ c: number; amount: number }>(
      `select count(*)::int as c, coalesce(sum(amount_paise),0)::int as amount
       from wallet_transactions where account_id = $1 and idempotency_key = $2`,
      [accountId, key],
    );
    assert.equal(after?.c, 1);
    assert.equal(after?.amount, 50);
  });
});
