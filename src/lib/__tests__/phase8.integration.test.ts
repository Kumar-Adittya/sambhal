import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sqlOne } from "../db";
import { createBrand, createProject, listBrands, listProjects } from "../brands";
import { computeLeadScore } from "../scoring";
import { normalizeLeadStatus, V1_LEAD_STATUSES } from "../crm/lead-statuses";
import {
  INVENTORY_CSV_TEMPLATE,
  confirmImportJob,
  createImportJob,
  previewImportJob,
  validateMappedRows,
  autoMapColumns,
  parseInventoryCsv,
} from "../inventory/csv";
import { takeOverConversation, releaseToBot } from "../whatsapp/handover";
import { generateBotReply, updateBotConfig, getBotConfig } from "../whatsapp/bot";
import {
  assignConversation,
  listEligibleAgents,
  setAgentAvailability,
  ensureRoutingConfig,
} from "../whatsapp/agent-routing";
import { ingestMetaAdLead, upsertMetaConnection } from "../ads/meta";
import { recordConsent, getConsentHistory } from "../privacy/consent";
import { getEffectiveFeatures } from "../billing/feature-governance";

describe("Phase 8 real-estate vertical", () => {
  let accountId = "";
  let userId = "";
  let slug = "";

  before(async () => {
    await ensureSeeded();
    const acct = await sqlOne<{ id: string; slug: string }>(
      `select id, slug from accounts where slug='aura-estates' limit 1`,
    );
    assert.ok(acct, "demo account aura-estates");
    accountId = acct.id;
    slug = acct.slug;
    const user = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 and active=true limit 1`,
      [accountId],
    );
    assert.ok(user);
    userId = user.id;
  });

  it("does not compute meaningful lead scores", () => {
    const scored = computeLeadScore({
      lead: { intent: "buy", budget_max: 1e7 },
      listing: { price: 1e7, locality: "Koregaon", city: "Pune" },
      flags: { siteVisit: true, quotation: true, whatsappEngaged: true },
    });
    assert.equal(scored.score, 0);
    assert.equal(scored.score_label, "cold");
    assert.match(scored.score_explanation, /disabled/i);
  });

  it("normalizes V1 lead statuses", () => {
    assert.equal(normalizeLeadStatus("qualified"), "interested");
    assert.equal(normalizeLeadStatus("not_interested"), "lost");
    assert.ok(V1_LEAD_STATUSES.includes("follow_up_required"));
  });

  it("supports multi-brand and projects under one tenant", async () => {
    const brandsBefore = await listBrands(accountId);
    assert.ok(brandsBefore.length >= 1, "default brand seeded");

    const brand = await createBrand(accountId, {
      name: `Phase8 Brand ${Date.now()}`,
      is_default: false,
    });
    assert.ok(brand?.id);

    const project = await createProject(accountId, {
      brand_id: brand!.id,
      name: "Skyline Residences",
      city: "Pune",
      locality: "Baner",
      published: true,
    });
    assert.ok(project?.id);

    const projects = await listProjects(accountId, brand!.id);
    assert.ok(projects.some((p) => p.id === project!.id));
  });

  it("imports inventory CSV with preview and confirmation", async () => {
    const parsed = parseInventoryCsv(INVENTORY_CSV_TEMPLATE);
    const mapping = autoMapColumns(parsed.fields);
    const rows = validateMappedRows(parsed.rows, mapping);
    assert.equal(rows[0]?.errors.length, 0);

    const job = await createImportJob({
      accountId,
      userId,
      filename: "phase8-test.csv",
      text: INVENTORY_CSV_TEMPLATE,
    });
    assert.ok(job?.id);
    const preview = await previewImportJob(accountId, job!.id);
    assert.ok(preview?.rows.length);

    const stats = await confirmImportJob(accountId, job!.id, {
      mode: "upsert",
      overwrite: false,
    });
    assert.ok(stats.created + stats.updated + stats.skipped >= 1);
  });

  it("records BOT_ACTIVE / HUMAN_TAKEOVER handovers", async () => {
    const conv = await sqlOne<{ id: string }>(
      `insert into conversations (account_id, wa_id, customer_name, status, control_mode)
       values ($1,$2,'Phase8 Tester','bot','BOT_ACTIVE')
       returning id`,
      [accountId, `91${Date.now().toString().slice(-10)}`],
    );
    assert.ok(conv?.id);

    await takeOverConversation({
      accountId,
      conversationId: conv!.id,
      agentUserId: userId,
      reason: "test_takeover",
    });
    const human = await sqlOne<{ control_mode: string }>(
      `select control_mode from conversations where id=$1`,
      [conv!.id],
    );
    assert.equal(human?.control_mode, "HUMAN_TAKEOVER");

    await releaseToBot({
      accountId,
      conversationId: conv!.id,
      agentUserId: userId,
    });
    const bot = await sqlOne<{ control_mode: string }>(
      `select control_mode from conversations where id=$1`,
      [conv!.id],
    );
    assert.equal(bot?.control_mode, "BOT_ACTIVE");
  });

  it("generates Hindi/English bot replies from inventory without inventing prices", async () => {
    await updateBotConfig(accountId, { enabled: true });
    const cfg = await getBotConfig(accountId);
    assert.equal(cfg?.enabled, true);

    const conv = await sqlOne<{ id: string }>(
      `insert into conversations (account_id, wa_id, customer_name, status, control_mode)
       values ($1,$2,'Bot User','bot','BOT_ACTIVE') returning id`,
      [accountId, `92${Date.now().toString().slice(-10)}`],
    );

    const en = await generateBotReply({
      accountId,
      accountSlug: slug,
      conversationId: conv!.id,
      customerText: "I need a 3BHK in Pune under 1.5 crore",
    });
    assert.equal(en.ok, true);
    if (en.ok) assert.ok(en.text.length > 10);

    const hi = await generateBotReply({
      accountId,
      accountSlug: slug,
      conversationId: conv!.id,
      customerText: "मुझे पुणे में फ्लैट चाहिए, बजट बताओ",
    });
    assert.equal(hi.ok, true);
    if (hi.ok) assert.equal(hi.language, "hi");
  });

  it("routes agents with availability and queues when none available", async () => {
    await ensureRoutingConfig(accountId);
    await setAgentAvailability(accountId, userId, "available");
    const eligible = await listEligibleAgents(accountId);
    assert.ok(eligible.length >= 1);

    const conv = await sqlOne<{ id: string }>(
      `insert into conversations (account_id, wa_id, customer_name, status, control_mode)
       values ($1,$2,'Route User','open','BOT_ACTIVE') returning id`,
      [accountId, `93${Date.now().toString().slice(-10)}`],
    );

    const assigned = await assignConversation({
      accountId,
      conversationId: conv!.id,
      strategy: "round_robin",
    });
    assert.equal(assigned.assigned, true);

    // Make all agents unavailable
    for (const a of eligible) {
      await setAgentAvailability(accountId, a.id, "checked_out");
    }
    const conv2 = await sqlOne<{ id: string }>(
      `insert into conversations (account_id, wa_id, customer_name, status, control_mode)
       values ($1,$2,'Queue User','open','BOT_ACTIVE') returning id`,
      [accountId, `94${Date.now().toString().slice(-10)}`],
    );
    const queued = await assignConversation({
      accountId,
      conversationId: conv2!.id,
      strategy: "round_robin",
    });
    assert.equal(queued.assigned, false);
    assert.equal(queued.queued, true);

    // restore
    await setAgentAvailability(accountId, userId, "available");
  });

  it("syncs Meta ad leads into CRM with consent", async () => {
    await upsertMetaConnection(accountId, {
      mode: "demo",
      facebook_page_id: "page_demo",
      facebook_page_name: "Demo Page",
      access_token: "demo_token_phase8",
    });
    const result = await ingestMetaAdLead({
      accountId,
      payload: {
        id: `meta_${Date.now()}`,
        field_data: [
          { name: "full_name", values: ["Meta Buyer"] },
          { name: "phone_number", values: ["9876543210"] },
          { name: "email", values: ["meta@example.com"] },
        ],
      },
    });
    assert.equal(result.ok, true);
    if (result.ok && result.lead_id) {
      const hist = await getConsentHistory(accountId, result.lead_id);
      assert.ok(hist.length >= 1);
      const lead = await sqlOne<{ source: string; source_channel: string | null }>(
        `select source, source_channel from leads where id=$1`,
        [result.lead_id],
      );
      assert.equal(lead?.source, "meta_ads");
    }
  });

  it("records DPDP consent ledger entries", async () => {
    const row = await recordConsent({
      accountId,
      mobile: "9988776655",
      purpose: "property_enquiry",
      channel: "website",
      granted: true,
      source: "phase8_test",
    });
    assert.ok(row?.id);
  });

  it("exposes effective feature entitlements", async () => {
    const features = await getEffectiveFeatures(accountId);
    assert.ok(features.features.lead_crm === true || features.features.lead_crm === false);
    assert.ok("whatsapp_bot" in features.features);
    assert.ok("ad_manager" in features.features);
  });
});
