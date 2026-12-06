/**
 * Meta live path fixtures — no real Graph network calls.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { createHmac } from "node:crypto";

process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";

describe("whatsapp meta live fixtures", () => {
  before(async () => {
    const { ensureSeeded } = await import("@/lib/db");
    await ensureSeeded();
  });

  it("verifies Meta webhook signature valid and invalid", async () => {
    const { verifyMetaWebhookSignature } = await import(
      "@/lib/communications/meta-signature"
    );
    const secret = "test-app-secret-for-signature";
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const sig =
      "sha256=" + createHmac("sha256", secret).update(raw, "utf8").digest("hex");
    assert.equal(verifyMetaWebhookSignature(raw, sig, secret), true);
    assert.equal(verifyMetaWebhookSignature(raw, "sha256=deadbeef", secret), false);
    assert.equal(verifyMetaWebhookSignature(raw, null, secret), false);
  });

  it("builds template components and upserts Graph fixture templates", async () => {
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);

    const {
      buildTemplateComponents,
      normalizeTemplateBodyParams,
      upsertWaTemplatesFromGraphData,
    } = await import("@/lib/whatsapp/templates");

    const components = buildTemplateComponents({
      bodyParams: ["Priya", "Whitefield"],
      headerText: "Visit reminder",
    });
    assert.equal(components.length, 2);
    assert.equal(components[0]?.type, "header");
    assert.equal(components[1]?.type, "body");
    assert.deepEqual(normalizeTemplateBodyParams({ body: ["a", "b"] }), ["a", "b"]);

    const { synced } = await upsertWaTemplatesFromGraphData(account!.id, [
      {
        id: "meta_tpl_1",
        name: "visit_reminder",
        language: "en",
        status: "APPROVED",
        category: "UTILITY",
        components: [
          { type: "BODY", text: "Hello {{1}}, visit at {{2}}" },
        ],
      },
      {
        id: "meta_tpl_2",
        name: "promo_blocked",
        language: "en",
        status: "REJECTED",
        category: "MARKETING",
        components: [],
        rejected_reason: "policy",
      },
    ]);
    assert.equal(synced, 2);

    const approved = await sqlOne<{ status: string; body_preview: string | null }>(
      `select status, body_preview from wa_message_templates
       where account_id=$1 and name='visit_reminder' and language='en'`,
      [account!.id],
    );
    assert.equal(approved?.status, "approved");
    assert.match(approved?.body_preview || "", /Hello/);

    const rejected = await sqlOne<{ status: string }>(
      `select status from wa_message_templates
       where account_id=$1 and name='promo_blocked'`,
      [account!.id],
    );
    assert.equal(rejected?.status, "rejected");
  });

  it("sendWhatsAppTemplate demo path never claims live delivery", async () => {
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);
    const { sendWhatsAppTemplate } = await import("@/lib/whatsapp/cloud-api");
    const result = await sendWhatsAppTemplate({
      accountId: account!.id,
      toWaId: "910000049999",
      templateName: "visit_reminder",
      languageCode: "en",
      bodyPreview: "Hello",
      forceDemo: true,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.simulated, true);
      assert.equal(result.delivery_status, "demo_simulated");
    }
  });

  it("outside care window requires approved template gate", async () => {
    const { sql, sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);
    const conv = await sqlOne<{ id: string }>(
      `insert into conversations (account_id, wa_id, status, control_mode, inbox_status)
       values ($1,'910000048888','open','HUMAN_TAKEOVER','open')
       returning id`,
      [account!.id],
    );
    assert.ok(conv?.id);
    // Inbound older than 24h
    await sql(
      `insert into conversation_messages
         (conversation_id, account_id, direction, body, delivery_status, created_at)
       values ($1,$2,'inbound','hi','delivered', now() - interval '25 hours')`,
      [conv!.id, account!.id],
    );

    const { assertInboxOutboundAllowed, getApprovedWaTemplate } = await import(
      "@/lib/inbox/compliance"
    );
    const denied = await assertInboxOutboundAllowed({
      accountId: account!.id,
      conversationId: conv!.id,
      waId: "910000048888",
      forceDemo: false,
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.code, "outside_care_window");

    await sql(
      `insert into wa_message_templates (account_id, name, language, status, body_preview)
       values ($1,'care_window_tpl','en','approved','Hello {{1}}')
       on conflict (account_id, name, language) do update set status='approved'`,
      [account!.id],
    );
    const tpl = await getApprovedWaTemplate(account!.id, "care_window_tpl");
    assert.ok(tpl);

    const allowed = await assertInboxOutboundAllowed({
      accountId: account!.id,
      conversationId: conv!.id,
      waId: "910000048888",
      usesApprovedTemplate: true,
      forceDemo: false,
    });
    assert.equal(allowed.ok, true);
    if (allowed.ok) assert.equal(allowed.withinCareWindow, false);
  });
});
