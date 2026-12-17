/**
 * Phases 5–9: gateway isolation, templates, campaigns, bots routing, webhooks.
 * Provider Graph calls are mocked / demo-simulated — not live Meta verification.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  getWaAdminGate,
  saveWaCloudConfig,
  sendWhatsAppText,
  sendWhatsAppTemplate,
} from "@/lib/whatsapp/cloud-api";
import {
  listWaConnections,
  resolveInboundWaRoute,
  resolveWaSendContext,
} from "@/lib/whatsapp/gateway";
import {
  isWaTemplateSendable,
  mapMetaStatus,
  planWhatsAppTemplateSend,
  resolveCampaignWaTemplate,
  upsertWaTemplatesFromGraphData,
} from "@/lib/whatsapp/templates";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";
import {
  beginWebhookEvent,
  buildProviderEventId,
  completeWebhookEvent,
  hashWebhookPayload,
  listDeadLetterWebhookEvents,
} from "@/lib/whatsapp/webhook-events";
import { takeOverConversation, releaseToBot } from "@/lib/whatsapp/handover";
import { conversationAllowsBot } from "@/lib/whatsapp/bot";
import { encryptPortalCredentials } from "@/lib/integrations/portals/crypto";

describe("whatsapp gateway phases 5-9", () => {
  let accountA = "";
  let accountB = "";

  before(async () => {
    await ensureSeeded();
    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    assert.ok(rows[0]?.id && rows[1]?.id);
    accountA = rows[0]!.id;
    accountB = rows[1]!.id;
  });

  after(async () => {
    for (const id of [accountA, accountB]) {
      await sql(`delete from wa_webhook_events where account_id=$1`, [id]).catch(() => undefined);
      await sql(`delete from wa_message_templates where account_id=$1`, [id]).catch(() => undefined);
      await sql(`delete from campaign_audience where account_id=$1`, [id]).catch(() => undefined);
      await sql(`delete from campaign_messages where account_id=$1`, [id]).catch(() => undefined);
      await sql(`delete from marketing_campaigns where account_id=$1`, [id]).catch(() => undefined);
    }
  });

  it("resolves connection/phone with tenant isolation", async () => {
    await saveWaCloudConfig({
      accountId: accountA,
      accessToken: "gw_token_a",
      phoneNumberId: "pnid_gw_a",
      wabaId: "waba_gw_a",
      mode: "live",
    });
    await saveWaCloudConfig({
      accountId: accountB,
      accessToken: "gw_token_b",
      phoneNumberId: "pnid_gw_b",
      wabaId: "waba_gw_b",
      mode: "live",
    });

    const ctxA = await resolveWaSendContext({ accountId: accountA });
    assert.equal(ctxA.phoneNumberId, "pnid_gw_a");
    assert.equal(ctxA.wabaId, "waba_gw_a");
    assert.ok(ctxA.accessToken);
    assert.notEqual(ctxA.accessToken, "gw_token_b");

    const cross = await resolveWaSendContext({
      accountId: accountA,
      phoneNumberId: "pnid_gw_b",
    });
    assert.equal(cross.liveOutboundAllowed, false);
    assert.ok(
      cross.blockReason === "connection_missing" || cross.phoneNumberId !== "pnid_gw_b",
    );

    const inbound = await resolveInboundWaRoute({ phoneNumberId: "pnid_gw_a" });
    assert.equal(inbound?.accountId, accountA);
    assert.notEqual(inbound?.accountId, accountB);

    const list = await listWaConnections(accountA);
    assert.ok(list.length >= 1);
    assert.ok(!JSON.stringify(list).includes("gw_token"));
  });

  it("blocks suspended and reauth-required outbound", async () => {
    await sql(
      `update account_wa set connection_status='connected', mode='live',
         suspended_by_admin=true, updated_at=now() where account_id=$1`,
      [accountA],
    );
    const gate = await getWaAdminGate(accountA);
    assert.equal(gate.live_outbound_allowed, false);
    assert.equal(gate.block_reason, "suspended_by_admin");

    const send = await sendWhatsAppText({
      accountId: accountA,
      toWaId: "919999000001",
      body: "should block",
    });
    assert.equal(send.ok, false);
    if (!send.ok) assert.equal(send.error, "suspended_by_admin");

    await sql(
      `update account_wa set suspended_by_admin=false, reauth_required_at=now(),
         updated_at=now() where account_id=$1`,
      [accountA],
    );
    const reauth = await sendWhatsAppTemplate({
      accountId: accountA,
      toWaId: "919999000001",
      templateName: "hello_world",
      languageCode: "en",
    });
    assert.equal(reauth.ok, false);
    if (!reauth.ok) assert.equal(reauth.error, "reauth_required");

    await sql(
      `update account_wa set reauth_required_at=null, connection_status='connected',
         updated_at=now() where account_id=$1`,
      [accountA],
    );
  });

  it("maps template statuses and refuses non-approved sends", async () => {
    assert.equal(mapMetaStatus("APPROVED"), "approved");
    assert.equal(mapMetaStatus("PAUSED"), "paused");
    assert.equal(mapMetaStatus("DISABLED"), "disabled");
    assert.equal(isWaTemplateSendable("approved"), true);
    assert.equal(isWaTemplateSendable("paused"), false);
    assert.equal(isWaTemplateSendable("rejected"), false);

    await upsertWaTemplatesFromGraphData(accountA, [
      {
        name: "promo_paused",
        language: "en",
        status: "PAUSED",
        category: "MARKETING",
        components: [{ type: "BODY", text: "Hi {{1}}" }],
      },
      {
        name: "hello_world",
        language: "en",
        status: "APPROVED",
        category: "UTILITY",
        components: [{ type: "BODY", text: "Hello World" }],
      },
    ]);

    const paused = await sqlOne<{ status: string }>(
      `select status from wa_message_templates where account_id=$1 and name='promo_paused'`,
      [accountA],
    );
    assert.equal(paused?.status, "paused");

    const plan = planWhatsAppTemplateSend({
      components: [{ type: "BODY", text: "Hello World" }],
      templateName: "hello_world",
    });
    assert.equal(plan.ok, true);
  });

  it("campaign queue uses approved Meta template and never free-form fallback", async () => {
    await upsertWaTemplatesFromGraphData(accountA, [
      {
        name: "camp_hello",
        language: "en",
        status: "APPROVED",
        category: "UTILITY",
        components: [{ type: "BODY", text: "Hello {{1}}" }],
      },
    ]);
    const campaign = await sqlOne<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, campaign_key, channel, status, message_body,
         meta_template_name, meta_template_language, scheduled_at, started_at, skip_no_consent
       ) values ($1,'GW camp','whatsapp',$2,'whatsapp','sending','ignored body',
                 'camp_hello','en',now(),now(),false)
       returning id`,
      [accountA, `gw_camp_${Date.now()}`],
    );
    assert.ok(campaign);
    await sql(
      `insert into campaign_audience (account_id, campaign_id, name, phone, status)
       values ($1,$2,'Ada','919888000111','queued')`,
      [accountA, campaign.id],
    );

    // WhatsApp pricing is active (migrations 035/036): fund the wallet so the
    // reservation succeeds and the test exercises the send path, not the balance gate.
    await sql(
      `insert into communication_wallets (account_id, balance_paise) values ($1, 100000)
       on conflict (account_id) do update set balance_paise = greatest(communication_wallets.balance_paise, 100000)`,
      [accountA],
    );

    const resolved = await resolveCampaignWaTemplate({
      accountId: accountA,
      campaignId: campaign.id,
    });
    assert.equal(resolved.ok, true);

    const result = await processWhatsAppCampaignQueue({
      accountId: accountA,
      campaignId: campaign.id,
    });
    assert.ok(result.demo + result.sent + result.failed >= 1);
    const aud = await sqlOne<{ status: string; meta: Record<string, unknown> | null }>(
      `select status, meta from campaign_audience where campaign_id=$1`,
      [campaign.id],
    );
    assert.ok(aud);
    if (aud.status === "demo_simulated" || aud.status === "sent") {
      assert.equal(aud.meta?.template_name, "camp_hello");
    }

    // Rejected template must fail — no text fallback.
    await sql(
      `update wa_message_templates set status='rejected' where account_id=$1 and name='camp_hello'`,
      [accountA],
    );
    const campaign2 = await sqlOne<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, campaign_key, channel, status, message_body,
         meta_template_name, meta_template_language, scheduled_at, started_at, skip_no_consent
       ) values ($1,'GW camp reject','whatsapp',$2,'whatsapp','sending','would be text',
                 'camp_hello','en',now(),now(),false)
       returning id`,
      [accountA, `gw_camp_rej_${Date.now()}`],
    );
    await sql(
      `insert into campaign_audience (account_id, campaign_id, name, phone, status)
       values ($1,$2,'Bob','919888000222','queued')`,
      [accountA, campaign2!.id],
    );
    const rejected = await processWhatsAppCampaignQueue({
      accountId: accountA,
      campaignId: campaign2!.id,
    });
    assert.ok(rejected.failed >= 1);
    const row = await sqlOne<{ skip_reason: string | null }>(
      `select skip_reason from campaign_audience where campaign_id=$1`,
      [campaign2!.id],
    );
    assert.match(String(row?.skip_reason || ""), /meta_template_/);
  });

  it("preserves agent handover and bot gating", async () => {
    const agent = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 order by created_at asc limit 1`,
      [accountA],
    );
    assert.ok(agent?.id);
    const conv = await sqlOne<{ id: string }>(
      `insert into conversations
         (account_id, wa_id, customer_name, status, control_mode, inbox_status, last_message_at)
       values ($1,'919777000001','Handover','bot','BOT_ACTIVE','open',now())
       returning id`,
      [accountA],
    );
    assert.ok(conv);
    assert.equal(await conversationAllowsBot(accountA, conv.id), true);
    await takeOverConversation({
      accountId: accountA,
      conversationId: conv.id,
      agentUserId: agent.id,
      reason: "test_takeover",
    });
    assert.equal(await conversationAllowsBot(accountA, conv.id), false);
    await releaseToBot({
      accountId: accountA,
      conversationId: conv.id,
      agentUserId: agent.id,
      reason: "test_release",
    });
    assert.equal(await conversationAllowsBot(accountA, conv.id), true);
  });

  it("webhook ledger dedups and supports dead-letter", async () => {
    const providerEventId = buildProviderEventId({
      messageId: `wamid.DEDUP_${Date.now()}`,
    });
    assert.ok(providerEventId);
    const hash = hashWebhookPayload(`{"test":true,"id":"${providerEventId}"}`);

    const first = await beginWebhookEvent({
      accountId: accountA,
      phoneNumberId: "pnid_gw_a",
      providerEventId,
      payloadHash: hash,
      detail: { kind: "test" },
    });
    assert.ok(first);
    assert.equal(first.duplicate, false);
    await completeWebhookEvent({ id: first.id, status: "processed" });

    const second = await beginWebhookEvent({
      accountId: accountA,
      phoneNumberId: "pnid_gw_a",
      providerEventId,
      payloadHash: hash,
    });
    assert.ok(second);
    assert.equal(second.duplicate, true);

    // Force dead-letter via max attempts on a fresh id.
    const retryId = `msg:retry_${Date.now()}`;
    const r1 = await beginWebhookEvent({
      accountId: accountA,
      providerEventId: retryId,
      payloadHash: hash,
    });
    assert.ok(r1 && !r1.duplicate);
    await completeWebhookEvent({ id: r1.id, status: "error", lastError: "transient" });
    for (let i = 0; i < 6; i++) {
      await beginWebhookEvent({
        accountId: accountA,
        providerEventId: retryId,
        payloadHash: hash,
      });
    }
    const dead = await listDeadLetterWebhookEvents(20);
    assert.ok(dead.some((d) => d.provider_event_id === retryId));
  });

  it("production-like signature requirement remains fail-closed", async () => {
    const previous = process.env.WHATSAPP_REQUIRE_SIGNATURE;
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    process.env.WHATSAPP_REQUIRE_SIGNATURE = "1";
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    try {
      const { POST } = await import("@/app/api/webhooks/whatsapp/route");
      // No app secret configured for this payload → 401
      const res = await POST(
        new Request("http://localhost/api/webhooks/whatsapp", {
          method: "POST",
          body: JSON.stringify({ object: "whatsapp_business_account", entry: [] }),
          headers: { "content-type": "application/json" },
        }),
      );
      assert.equal(res.status, 401);
    } finally {
      if (previous == null) delete process.env.WHATSAPP_REQUIRE_SIGNATURE;
      else process.env.WHATSAPP_REQUIRE_SIGNATURE = previous;
      if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
    }
  });

  it("does not expose encrypted credentials through gateway listings", async () => {
    const enc = encryptPortalCredentials({ value: "secret_should_not_leak" });
    assert.ok(enc.startsWith("v1:"));
    const listed = await listWaConnections(accountA);
    const blob = JSON.stringify(listed);
    assert.equal(blob.includes("secret_should_not_leak"), false);
    assert.equal(blob.includes(enc), false);
  });
});
