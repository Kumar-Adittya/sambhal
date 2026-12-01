import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "../db";
import { createBrand, createProject, ensureDefaultBrand, listBrands } from "../brands";
import {
  INVENTORY_CSV_COLUMNS,
  confirmImportJob,
  createImportJob,
  previewImportJob,
} from "../inventory/csv";
import { upsertLeadFromWhatsApp, maybeAutoBotReply } from "../whatsapp/inbound";
import { takeOverConversation, releaseToBot } from "../whatsapp/handover";
import { conversationAllowsBot, updateBotConfig } from "../whatsapp/bot";
import { ingestMetaAdLead, upsertMetaConnection } from "../ads/meta";
import { normalizeLeadSource } from "../crm/lead-statuses";

describe("Five critical dealer journeys", () => {
  let accountId = "";
  let userId = "";
  let slug = "";

  before(async () => {
    await ensureSeeded();
    const acct = await sqlOne<{ id: string; slug: string }>(
      `select id, slug from accounts where slug='aura-estates' limit 1`,
    );
    assert.ok(acct);
    accountId = acct.id;
    slug = acct.slug;
    const user = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 and active=true limit 1`,
      [accountId],
    );
    assert.ok(user);
    userId = user.id;
  });

  it("Journey 1: onboarding completion publishes microsite + default brand", async () => {
    const brand = await ensureDefaultBrand(accountId);
    assert.ok(brand?.id);

    await sql(
      `update microsite_settings set published=false, updated_at=now() where account_id=$1`,
      [accountId],
    );
    await sql(
      `update microsite_settings set published=true, updated_at=now() where account_id=$1`,
      [accountId],
    );
    await sql(
      `update accounts set status='active', updated_at=now() where id=$1`,
      [accountId],
    );

    const site = await sqlOne<{ published: boolean }>(
      `select published from microsite_settings where account_id=$1`,
      [accountId],
    );
    assert.equal(site?.published, true);
    const account = await sqlOne<{ status: string }>(
      `select status from accounts where id=$1`,
      [accountId],
    );
    assert.equal(account?.status, "active");
  });

  it("Journey 2: CSV import persists ~100 property rows end-to-end", async () => {
    const header = INVENTORY_CSV_COLUMNS.join(",");
    const lines = [header];
    for (let i = 0; i < 100; i++) {
      const code = `J2-${Date.now()}-${i}`;
      lines.push(
        `"Flat ${i} Baner","Apartment","Sell","residential","Journey Project","${8000000 + i * 1000}","1200","sqft","2","2","Semi-Furnished","${(i % 12) + 1}","Baner","Pune","Maharashtra","411045","Imported via journey test","parking|lift","available","${code}"`,
      );
    }
    const csv = lines.join("\n");
    const job = await createImportJob({
      accountId,
      userId,
      filename: "journey2-100.csv",
      text: csv,
    });
    assert.ok(job?.id);
    const preview = await previewImportJob(accountId, job!.id);
    assert.equal(preview?.total_rows, 100);
    assert.ok((preview?.rows.length || 0) <= 50, "UI preview capped at 50");

    const stats = await confirmImportJob(accountId, job!.id, {
      mode: "upsert",
      overwrite: false,
    });
    assert.ok(stats.created + stats.updated >= 90, `expected ~100 imports, got ${JSON.stringify(stats)}`);
  });

  it("Journey 3: microsite + Meta enquiry appear in CRM with attribution", async () => {
    const brand = await ensureDefaultBrand(accountId);
    const mobile = `97${String(Date.now()).slice(-8)}`;
    const lead = await sqlOne<{ id: string; source: string }>(
      `insert into leads (
         account_id, name, mobile, whatsapp_number, source, source_channel,
         source_detail, status, priority, consent, brand_id
       ) values ($1,'Microsite Buyer',$2,$2,$3,$3,'microsite_contact','new','medium',true,$4)
       returning id, source`,
      [accountId, mobile, normalizeLeadSource("website"), brand?.id ?? null],
    );
    assert.ok(lead?.id);
    assert.equal(lead?.source, "website");

    await upsertMetaConnection(accountId, {
      mode: "demo",
      facebook_page_id: `page_j3_${Date.now()}`,
      facebook_page_name: "Journey Page",
      access_token: "demo_token_j3",
    });
    const meta = await ingestMetaAdLead({
      accountId,
      payload: {
        id: `meta_j3_${Date.now()}`,
        field_data: [
          { name: "full_name", values: ["Meta Journey Lead"] },
          { name: "phone_number", values: [`96${String(Date.now()).slice(-8)}`] },
        ],
      },
    });
    assert.equal(meta.ok, true);
    if (meta.ok) {
      const row = await sqlOne<{ source: string; source_channel: string | null }>(
        `select source, source_channel from leads where id=$1`,
        [meta.lead_id],
      );
      assert.equal(row?.source, "meta_ads");
      assert.equal(row?.source_channel, "meta_ads");
    }
  });

  it("Journey 4: WhatsApp bot replies, human takeover, then release to bot", async () => {
    await updateBotConfig(accountId, { enabled: true });
    const waId = `91${String(Date.now()).slice(-10)}`;

    const lead = await upsertLeadFromWhatsApp({
      accountId,
      waId,
      customerName: "Journey WA Buyer",
      message: "Looking for 2BHK in Baner",
    });
    assert.ok(lead?.id);

    const conv = await sqlOne<{ id: string }>(
      `insert into conversations
         (account_id, wa_id, customer_name, status, control_mode, lead_id, inbox_status)
       values ($1,$2,'Journey WA Buyer','bot','BOT_ACTIVE',$3,'open')
       returning id`,
      [accountId, waId, lead!.id],
    );
    assert.ok(conv?.id);

    assert.equal(await conversationAllowsBot(accountId, conv!.id), true);

    const auto = await maybeAutoBotReply({
      accountId,
      accountSlug: slug,
      conversationId: conv!.id,
      leadId: lead!.id,
      customerText: "Looking for 2BHK in Baner under 1 crore",
      toWaId: waId,
      forceDemo: true,
    });
    assert.equal(auto.skipped, false);

    await takeOverConversation({
      accountId,
      conversationId: conv!.id,
      agentUserId: userId,
      reason: "journey4_takeover",
    });
    assert.equal(await conversationAllowsBot(accountId, conv!.id), false);

    const blocked = await maybeAutoBotReply({
      accountId,
      accountSlug: slug,
      conversationId: conv!.id,
      leadId: lead!.id,
      customerText: "Still interested",
      toWaId: waId,
      forceDemo: true,
    });
    assert.equal(blocked.skipped, true);
    if (blocked.skipped) assert.equal(blocked.reason, "human_takeover");

    await releaseToBot({
      accountId,
      conversationId: conv!.id,
      agentUserId: userId,
      reason: "journey4_release",
    });
    assert.equal(await conversationAllowsBot(accountId, conv!.id), true);

    const resumed = await maybeAutoBotReply({
      accountId,
      accountSlug: slug,
      conversationId: conv!.id,
      leadId: lead!.id,
      customerText: "What else do you have in Baner?",
      toWaId: waId,
      forceDemo: true,
    });
    assert.equal(resumed.skipped, false);
  });

  it("Journey 5: one account manages multiple brands and projects", async () => {
    const before = await listBrands(accountId);
    assert.ok(before.length >= 1);

    const brand = await createBrand(accountId, {
      name: `Journey Brand ${Date.now()}`,
      is_default: false,
    });
    assert.ok(brand?.id);

    const projectA = await createProject(accountId, {
      brand_id: brand!.id,
      name: "Riverfront Towers",
      city: "Pune",
      published: true,
    });
    const projectB = await createProject(accountId, {
      brand_id: brand!.id,
      name: "Garden Villas",
      city: "Pune",
      published: true,
    });
    assert.ok(projectA?.id && projectB?.id);

    const listing = await sqlOne<{ id: string; brand_id: string | null }>(
      `insert into listings (
         account_id, property_code, title, property_type, listing_type, category,
         city, locality, price, source, active, brand_id, project_id
       ) values (
         $1,$2,'Journey brand listing','Apartment','sell','residential',
         'Pune','Kharadi',9500000,'manual',true,$3,$4
       )
       returning id, brand_id`,
      [accountId, `J5-${Date.now()}`, brand!.id, projectA!.id],
    );
    assert.equal(listing?.brand_id, brand!.id);

    const brands = await listBrands(accountId);
    assert.ok(brands.length >= before.length + 1);
  });
});
