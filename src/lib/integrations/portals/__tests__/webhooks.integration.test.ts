import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensurePortalDemoLeads } from "../demo-leads";
import { getPortalLeadAnalytics } from "../lead-analytics";
import { updateAssignmentRule } from "../lead-assignment";
import { ingestPortalLead } from "../lead-ingest";
import { submitDistribution } from "../service";
import { enqueueWebhookJob, processQueuedWebhookJobs } from "../webhook-jobs";
import {
  rateLimitWebhook,
  verifyPortalWebhook,
  webhookAccountHint,
  webhookAccountSlugHint,
} from "../webhook-auth";
import { getPortalAdapter } from "../registry";
import { PORTAL_CODES } from "../types";

describe("Phase 3 — webhook auth helpers", () => {
  it("allows unsigned webhooks when secret is unset (demo)", () => {
    const prev = process.env.PORTAL_WEBHOOK_SECRET;
    delete process.env.PORTAL_WEBHOOK_SECRET;
    delete process.env.N8N_WEBHOOK_SECRET;
    const req = new Request("http://localhost/api/webhooks/portals/99acres", {
      method: "POST",
    });
    const auth = verifyPortalWebhook(req, "99acres");
    assert.equal(auth.ok, true);
    assert.equal(auth.demo, true);
    if (prev !== undefined) process.env.PORTAL_WEBHOOK_SECRET = prev;
  });

  it("rejects wrong secret when configured", () => {
    process.env.PORTAL_WEBHOOK_SECRET = "test-secret-phase3";
    const req = new Request("http://localhost/api/webhooks/portals/housing", {
      method: "POST",
      headers: { "x-sambhal-portal-secret": "wrong" },
    });
    const auth = verifyPortalWebhook(req, "housing");
    assert.equal(auth.ok, false);
    delete process.env.PORTAL_WEBHOOK_SECRET;
  });

  it("accepts matching secret header", () => {
    process.env.PORTAL_WEBHOOK_SECRET = "test-secret-phase3";
    const req = new Request("http://localhost/api/webhooks/portals/housing", {
      method: "POST",
      headers: { "x-sambhal-portal-secret": "test-secret-phase3" },
    });
    const auth = verifyPortalWebhook(req, "housing");
    assert.equal(auth.ok, true);
    assert.equal(auth.demo, false);
    delete process.env.PORTAL_WEBHOOK_SECRET;
  });

  it("accepts HMAC sha256 signature when supported", () => {
    const secret = "hmac-secret-phase3";
    process.env.PORTAL_WEBHOOK_SECRET = secret;
    const body = JSON.stringify({ enquiryId: "sig-1", name: "Sig", mobile: "9000000001" });
    const digest = createHmac("sha256", secret).update(body).digest("hex");
    const req = new Request("http://localhost/api/webhooks/portals/99acres", {
      method: "POST",
      headers: { "x-sambhal-signature": `sha256=${digest}` },
      body,
    });
    const auth = verifyPortalWebhook(req, "99acres", body);
    assert.equal(auth.ok, true);
    assert.equal(auth.method, "hmac");
    delete process.env.PORTAL_WEBHOOK_SECRET;
  });

  it("parses account uuid and slug hints safely", () => {
    const uuid = "11111111-1111-4111-8111-111111111111";
    const good = new Request("http://localhost", {
      headers: {
        "x-sambhal-account-id": uuid,
        "x-sambhal-account-slug": "aura-estates",
      },
    });
    assert.equal(webhookAccountHint(good), uuid);
    assert.equal(webhookAccountSlugHint(good), "aura-estates");

    const bad = new Request("http://localhost", {
      headers: {
        "x-sambhal-account-id": "not-a-uuid",
        "x-sambhal-account-slug": "Bad Slug!",
      },
    });
    assert.equal(webhookAccountHint(bad), null);
    assert.equal(webhookAccountSlugHint(bad), null);
  });

  it("rate limits after threshold", () => {
    const key = `phase3-rl-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      assert.equal(rateLimitWebhook(key, 3, 60_000).ok, true);
    }
    assert.equal(rateLimitWebhook(key, 3, 60_000).ok, false);
  });
});

describe("Phase 3 — lead normalization across portals", () => {
  for (const code of PORTAL_CODES) {
    it(`${code}: normalizeLead returns null for empty payload`, () => {
      const adapter = getPortalAdapter(code);
      assert.equal(adapter.normalizeLead({}), null);
    });
  }

  it("99acres normalizes enquiry payload", () => {
    const lead = getPortalAdapter("99acres").normalizeLead({
      enquiryId: "99A-ENQ-1",
      name: "Riya Shah",
      mobile: "9876543210",
      locality: "Worli",
      budget: 50000000,
      propertyId: "EXT-99-1",
      message: "Site visit this weekend",
    });
    assert.ok(lead);
    assert.equal(lead.externalLeadId, "99A-ENQ-1");
    assert.equal(lead.mobile, "9876543210");
    assert.equal(lead.externalListingId, "EXT-99-1");
  });

  it("justdial supports email lead channel capability", () => {
    const adapter = getPortalAdapter("justdial");
    assert.equal(adapter.capabilities.webhookLeads, false);
    assert.equal(adapter.capabilities.emailLeads, true);
    const lead = adapter.normalizeLead({
      jd_lead_id: "JD-1",
      cname: "Amit",
      mobile: "9988776655",
      area: "Andheri",
      enquiry: "Need 2BHK",
    });
    assert.ok(lead);
    assert.equal(lead.name, "Amit");
  });
});

describe("Phase 3 — lead ingest CRM + tenancy", () => {
  let auraId = "";
  let nestId = "";
  let auraListingId = "";
  let externalListingId = "";

  before(async () => {
    await ensureSeeded();
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    const nest = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'nestfind'`,
    );
    assert.ok(aura && nest);
    auraId = aura.id;
    nestId = nest.id;

    const listing = await sqlOne<{ id: string; property_code: string }>(
      `select id, property_code from listings where account_id = $1 order by property_code limit 1`,
      [auraId],
    );
    assert.ok(listing);
    auraListingId = listing.id;

    const published = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["99acres"],
      action: "publish",
    });
    assert.ok(!("error" in published));
    assert.ok(published.results?.length);

    const portalListing = await sqlOne<{ id: string; external_listing_id: string | null }>(
      `select id, external_listing_id from portal_listings
       where account_id = $1 and listing_id = $2 and portal_code = '99acres'
       order by updated_at desc limit 1`,
      [auraId, auraListingId],
    );
    assert.ok(portalListing?.external_listing_id);
    externalListingId = portalListing.external_listing_id!;
  });

  it("ingests webhook lead into Aura CRM with portal source", async () => {
    const result = await ingestPortalLead({
      portalCode: "99acres",
      accountIdHint: auraId,
      channel: "webhook",
      payload: {
        enquiryId: `99A-P3-${Date.now()}`,
        name: "Phase Three Buyer",
        mobile: "9111222333",
        email: "buyer.p3@example.com",
        locality: "Worli",
        budget: 60000000,
        propertyId: externalListingId,
        message: "Interested via 99acres webhook",
        intent: "buy",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.duplicate, false);
    assert.equal(result.accountId, auraId);
    assert.equal(result.channel, "webhook");
    assert.ok(result.leadId);

    const lead = await sqlOne<{
      id: string;
      account_id: string;
      source: string;
      name: string;
      listing_id: string | null;
      external_lead_id: string | null;
    }>(`select id, account_id, source, name, listing_id, external_lead_id from leads where id = $1`, [
      result.leadId,
    ]);
    assert.ok(lead);
    assert.equal(lead.account_id, auraId);
    assert.equal(lead.source, "99acres");
    assert.equal(lead.listing_id, auraListingId);
    assert.ok(lead.external_lead_id);

    const activity = await sqlOne<{ id: string }>(
      `select id from lead_activities
       where account_id = $1 and lead_id = $2 and activity_type = 'portal_enquiry'`,
      [auraId, lead.id],
    );
    assert.ok(activity);

    const event = await sqlOne<{ id: string }>(
      `select id from website_events
       where account_id = $1 and event_type = 'portal_lead' and source = '99acres'`,
      [auraId],
    );
    assert.ok(event);

    const nestLead = await sqlOne<{ id: string }>(
      `select id from leads where account_id = $1 and id = $2`,
      [nestId, lead.id],
    );
    assert.equal(nestLead, null);
  });

  it("dedupes by portal event id", async () => {
    const enquiryId = `99A-DEDUP-${Date.now()}`;
    const payload = {
      enquiryId,
      name: "Dup Buyer",
      mobile: "9222333444",
      propertyId: externalListingId,
    };
    const first = await ingestPortalLead({
      portalCode: "99acres",
      accountIdHint: auraId,
      payload,
      channel: "webhook",
    });
    assert.equal(first.ok, true);
    const second = await ingestPortalLead({
      portalCode: "99acres",
      accountIdHint: auraId,
      payload,
      channel: "webhook",
    });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.duplicate, true);
    assert.equal(second.leadId, first.ok ? first.leadId : null);
  });

  it("resolves account via slug hint", async () => {
    const result = await ingestPortalLead({
      portalCode: "housing",
      accountSlugHint: "aura-estates",
      channel: "webhook",
      payload: {
        lead_id: `HSG-P3-${Date.now()}`,
        lead_name: "Slug Resolved",
        phone_number: "9333444555",
        locality: "Bandra",
        requirement: "3BHK",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.accountId, auraId);
  });

  it("fails securely when account cannot be resolved", async () => {
    const result = await ingestPortalLead({
      portalCode: "magicbricks",
      channel: "webhook",
      payload: {
        mbLeadId: `MB-ORPHAN-${Date.now()}`,
        userName: "Orphan Lead",
        userMobile: "9444555666",
      },
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error, "account_unresolved");
  });

  it("ingests Justdial via email channel fallback", async () => {
    const result = await ingestPortalLead({
      portalCode: "justdial",
      accountSlugHint: "aura-estates",
      channel: "email",
      payload: {
        jd_lead_id: `JD-EMAIL-${Date.now()}`,
        cname: "Email Lead",
        mobile: "9555666777",
        area: "Powai",
        enquiry: "Call back please",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.channel, "email");
    assert.equal(result.accountId, auraId);

    const lead = await sqlOne<{ message: string | null; source: string }>(
      `select message, source from leads where id = $1`,
      [result.leadId],
    );
    assert.ok(lead);
    assert.equal(lead.source, "justdial");
    assert.match(String(lead.message || ""), /\[email\]/);
  });

  it("Aura listing linkage never attaches NestFind inventory", async () => {
    const nestListing = await sqlOne<{ id: string }>(
      `select id from listings where account_id = $1 limit 1`,
      [nestId],
    );
    assert.ok(nestListing);

    const result = await ingestPortalLead({
      portalCode: "nobroker",
      accountIdHint: auraId,
      channel: "api",
      payload: {
        nbLeadId: `NB-ISO-${Date.now()}`,
        customerName: "Isolation Check",
        customerPhone: "9666777888",
        // Fake external id that won't match Aura portal_listings
        propertyId: "not-aura-external",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    const lead = await sqlOne<{ listing_id: string | null; account_id: string }>(
      `select listing_id, account_id from leads where id = $1`,
      [result.leadId],
    );
    assert.ok(lead);
    assert.equal(lead.account_id, auraId);
    assert.notEqual(lead.listing_id, nestListing.id);

    const cross = await sql(
      `select id from leads where account_id = $1 and id = $2`,
      [nestId, result.leadId],
    );
    assert.equal(cross.length, 0);
  });

  it("writes sync log for lead ingest", async () => {
    const log = await sqlOne<{ id: string; action: string }>(
      `select id, action from portal_sync_logs
       where account_id = $1 and action like 'lead_ingest_%'
       order by created_at desc limit 1`,
      [auraId],
    );
    assert.ok(log);
    assert.match(log.action, /^lead_ingest_/);
  });

  it("assigns lead to property owner and records activity", async () => {
    await updateAssignmentRule({
      accountId: auraId,
      strategy: "property_owner",
    });
    const result = await ingestPortalLead({
      portalCode: "housing",
      accountIdHint: auraId,
      channel: "webhook",
      payload: {
        lead_id: `HSG-ASSIGN-${Date.now()}`,
        lead_name: "Assigned Buyer",
        phone_number: "9777888999",
        locality: "Worli",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.ok(result.assignedToUserId);

    const lead = await sqlOne<{ assigned_to_user_id: string | null }>(
      `select assigned_to_user_id from leads where id=$1`,
      [result.leadId],
    );
    assert.equal(lead?.assigned_to_user_id, result.assignedToUserId);

    const activity = await sqlOne<{ id: string }>(
      `select id from lead_activities
       where account_id=$1 and lead_id=$2 and activity_type='assignment'`,
      [auraId, result.leadId],
    );
    assert.ok(activity);
  });

  it("keeps phone-duplicate as new enquiry with indicator (not discarded)", async () => {
    const phone = "9888777666";
    const first = await ingestPortalLead({
      portalCode: "magicbricks",
      accountIdHint: auraId,
      payload: {
        mbLeadId: `MB-PHONE-A-${Date.now()}`,
        userName: "Dup Phone One",
        userMobile: phone,
      },
    });
    assert.equal(first.ok, true);
    const second = await ingestPortalLead({
      portalCode: "nobroker",
      accountIdHint: auraId,
      channel: "api",
      payload: {
        nbLeadId: `NB-PHONE-B-${Date.now()}`,
        customerName: "Dup Phone Two",
        customerPhone: `+91${phone}`,
        message: "Same buyer new portal",
      },
    });
    assert.equal(second.ok, true);
    if (!second.ok || !first.ok) return;
    assert.equal(second.duplicate, false);
    assert.notEqual(second.leadId, first.leadId);

    const lead = await sqlOne<{ duplicate_of: string | null }>(
      `select duplicate_of from leads where id=$1`,
      [second.leadId],
    );
    assert.equal(lead?.duplicate_of, first.leadId);
  });

  it("ignores account_id planted in payload body", async () => {
    const result = await ingestPortalLead({
      portalCode: "99acres",
      accountIdHint: auraId,
      payload: {
        account_id: nestId,
        enquiryId: `99A-TRUST-${Date.now()}`,
        name: "Trust Check",
        mobile: "9000111222",
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.accountId, auraId);
  });

  it("labels DEMO sample enquiries", async () => {
    const result = await ingestPortalLead({
      portalCode: "99acres",
      accountIdHint: auraId,
      demoLabel: true,
      payload: {
        enquiryId: `99A-DEMO-${Date.now()}`,
        name: "Demo Buyer",
        mobile: "9000222333",
        message: "Sample enquiry",
        _demo: true,
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const lead = await sqlOne<{ message: string | null }>(
      `select message from leads where id=$1`,
      [result.leadId],
    );
    assert.match(String(lead?.message || ""), /\[DEMO\]/);
  });

  it("seeds realistic DEMO enquiries for all five portals", async () => {
    const seeded = await ensurePortalDemoLeads("aura-estates");
    assert.ok(seeded.seeded >= 0);
    const rows = await sql<{ source: string }>(
      `select distinct source from leads
       where account_id=$1 and message like '%[DEMO]%'
         and source = any($2::text[])`,
      [auraId, [...PORTAL_CODES]],
    );
    assert.equal(rows.length, 5);
  });

  it("computes portal lead analytics", async () => {
    const analytics = await getPortalLeadAnalytics(auraId);
    assert.ok(analytics.portal_summary.total >= 5);
    assert.ok(Array.isArray(analytics.by_source));
    assert.ok(Array.isArray(analytics.by_agent));
    assert.ok(Array.isArray(analytics.by_property));
  });

  it("queues webhook job and retries failed processing", async () => {
    const event = await sqlOne<{ id: string }>(
      `insert into portal_webhook_events
        (account_id, portal_code, event_id, payload, headers_meta, processing_status)
       values ($1,'housing',$2,$3::jsonb,'{}'::jsonb,'queued')
       returning id`,
      [
        null,
        `housing:RETRY-${Date.now()}`,
        JSON.stringify({
          lead_id: `HSG-RETRY-${Date.now()}`,
          lead_name: "Retry Lead",
          phone_number: "9000333444",
        }),
      ],
    );
    assert.ok(event);

    const jobId = await enqueueWebhookJob({
      accountId: null,
      portalCode: "housing",
      webhookEventId: event.id,
      channel: "webhook",
    });

    const first = await processQueuedWebhookJobs(10);
    const mine = first.find((r) => r.jobId === jobId);
    assert.ok(mine);
    assert.equal(mine?.ok, false);

    const job = await sqlOne<{ status: string; attempts: number }>(
      `select status, attempts from portal_webhook_jobs where id=$1`,
      [jobId],
    );
    assert.ok(job);
    assert.ok(job.attempts >= 1);
    assert.ok(job.status === "queued" || job.status === "failed");

    // Fix tenant and force immediate retry.
    await sql(
      `update portal_webhook_events set account_id=$2, processing_status='queued' where id=$1`,
      [event.id, auraId],
    );
    await sql(
      `update portal_webhook_jobs
       set status='queued', account_id=$2, available_at=now(), updated_at=now()
       where id=$1`,
      [jobId, auraId],
    );
    const second = await processQueuedWebhookJobs(10);
    const recovered = second.find((r) => r.jobId === jobId);
    assert.ok(recovered?.ok);
  });
});
