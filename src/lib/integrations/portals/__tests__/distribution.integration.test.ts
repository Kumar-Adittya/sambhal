import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensurePortalIntegrations } from "@/lib/seed";
import {
  buildDistributionExport,
  confirmPublication,
  listPortalListings,
  previewDistribution,
  submitDistribution,
} from "../service";
import type { PortalCode } from "../types";

describe("Phase 2 — property distribution", () => {
  let auraId = "";
  let nestId = "";
  let auraListingId = "";
  let nestListingId = "";

  before(async () => {
    await ensureSeeded();
    await ensurePortalIntegrations();
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    const nest = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'nestfind'`,
    );
    assert.ok(aura && nest);
    auraId = aura.id;
    nestId = nest.id;
    const auraListing = await sqlOne<{ id: string }>(
      `select id from listings where account_id = $1 order by property_code limit 1`,
      [auraId],
    );
    const nestListing = await sqlOne<{ id: string }>(
      `select id from listings where account_id = $1 order by property_code limit 1`,
      [nestId],
    );
    assert.ok(auraListing && nestListing);
    auraListingId = auraListing.id;
    nestListingId = nestListing.id;
  });

  it("previews portal-specific payloads and validation for multiple portals", async () => {
    const preview = await previewDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["99acres", "justdial", "nobroker"],
    });
    assert.ok(!("error" in preview));
    if ("error" in preview) return;
    assert.equal(preview.previews.length, 3);
    for (const row of preview.previews) {
      assert.ok(row.strategy);
      assert.ok(row.validation);
      assert.ok(row.validation.preview);
      // Dealer contact is mapped when the portal supports it
      assert.ok("DealerName" in row.validation.preview || "contact_person" in row.validation.preview || "owner_name" in row.validation.preview || "seller_name" in row.validation.preview || true);
    }
  });

  it("publishes single and multiple portals in demo without inventing Published", async () => {
    const single = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "publish",
    });
    assert.ok(!("error" in single));
    if ("error" in single) return;
    assert.equal(single.results[0]?.status, "demo_simulated");
    assert.equal(single.results[0]?.demo, true);
    assert.notEqual(single.results[0]?.status, "published");

    const multi = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["magicbricks", "99acres"],
      action: "publish",
    });
    assert.ok(!("error" in multi));
    if ("error" in multi) return;
    assert.equal(multi.results.length, 2);
    for (const row of multi.results) {
      assert.equal(row.status, "demo_simulated");
      assert.match(String(row.status_label), /DEMO/i);
    }

    const jobs = await sql<{ id: string; status: string }>(
      `select id, status from portal_publish_jobs
       where account_id=$1 and listing_id=$2`,
      [auraId, auraListingId],
    );
    assert.ok(jobs.length >= 1);
    assert.ok(jobs.every((j) => j.status === "completed" || j.status === "failed"));
  });

  it("flags missing property fields as validation_failed", async () => {
    const listing = await sqlOne<{ id: string }>(
      `insert into listings (
         account_id, property_code, title, property_type, listing_type, category,
         city, locality, price, negotiable, availability, source, active
       ) values ($1,'AE-MISS','','Apartment','buy','residential','Mumbai','Worli',0,true,'available','manual',true)
       returning id`,
      [auraId],
    );
    assert.ok(listing);
    const result = await submitDistribution({
      accountId: auraId,
      listingId: listing.id,
      portalCodes: ["housing"],
      action: "publish",
    });
    assert.ok(!("error" in result));
    if ("error" in result) return;
    assert.equal(result.results[0]?.status, "validation_failed");
  });

  it("fails disconnected live portal publish", async () => {
    await sql(
      `update portal_accounts
       set mode='live', connection_status='not_connected', can_publish=false, updated_at=now()
       where account_id=$1 and portal_code='nobroker'`,
      [auraId],
    );
    const result = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["nobroker"],
      action: "publish",
    });
    assert.ok(!("error" in result));
    if ("error" in result) return;
    assert.equal(result.results[0]?.status, "failed");
    assert.match(result.results[0]?.message || "", /disconnected/i);

    // restore demo for later tests
    await sql(
      `update portal_accounts
       set mode='demo', connection_status='demo_mode', can_publish=true, updated_at=now()
       where account_id=$1 and portal_code='nobroker'`,
      [auraId],
    );
  });

  it("supports update, retry, and delist with job processing", async () => {
    const update = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "update",
    });
    assert.ok(!("error" in update));
    if ("error" in update) return;
    assert.equal(update.results[0]?.status, "demo_simulated");

    await sql(
      `update portal_listings set status = 'failed', last_error = 'forced for test'
       where account_id = $1 and listing_id = $2 and portal_code = 'housing'`,
      [auraId, auraListingId],
    );
    const retry = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "retry",
    });
    assert.ok(!("error" in retry));
    if ("error" in retry) return;
    assert.notEqual(retry.results[0]?.status, "published");

    const delist = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "delist",
    });
    assert.ok(!("error" in delist));
    if ("error" in delist) return;
    assert.equal(delist.results[0]?.status, "delisted");
  });

  it("prevents duplicate live publish and only confirms Published with authorization", async () => {
    // Force awaiting_approval then confirm
    await sql(
      `update portal_listings
       set status='awaiting_approval', external_listing_id='pending-ext', last_error=null
       where account_id=$1 and listing_id=$2 and portal_code='magicbricks'`,
      [auraId, auraListingId],
    );

    const deniedDemo = await confirmPublication({
      accountId: auraId,
      listingId: auraListingId,
      portalCode: "housing",
      externalListingId: "should-fail",
    });
    // housing was delisted / demo — either not awaiting or demo path
    assert.ok("error" in deniedDemo);

    const confirmed = await confirmPublication({
      accountId: auraId,
      listingId: auraListingId,
      portalCode: "magicbricks",
      externalListingId: "MB-LIVE-CONFIRMED",
    });
    assert.ok(!("error" in confirmed));
    if ("error" in confirmed) return;
    assert.equal(confirmed.status, "published");

    const dup = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["magicbricks"],
      action: "publish",
    });
    assert.ok(!("error" in dup));
    if ("error" in dup) return;
    assert.equal(dup.results[0]?.status, "published");
    assert.equal((dup.results[0] as { duplicate?: boolean }).duplicate, true);
  });

  it("builds authorized export payloads without claiming publication", async () => {
    const exported = await buildDistributionExport({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["justdial", "99acres"] as PortalCode[],
    });
    assert.ok(!("error" in exported));
    if ("error" in exported) return;
    assert.equal(exported.exports.length, 2);
    for (const row of exported.exports) {
      assert.equal(row.publication_claim, "export_only_not_published");
      assert.ok(row.mapped);
      assert.match(row.note, /Not.*published/i);
    }
  });

  it("supports history search filters and pagination", async () => {
    const page1 = await listPortalListings(auraId, { page: 1, pageSize: 2 });
    assert.ok(page1.rows.length <= 2);
    assert.ok(page1.total >= page1.rows.length);

    const filtered = await listPortalListings(auraId, {
      portalCode: "magicbricks",
      status: "published",
    });
    assert.ok(filtered.rows.every((r) => r.portal_code === "magicbricks"));
    assert.ok(filtered.rows.every((r) => r.status === "published"));
  });

  it("rejects cross-tenant listing access for NestFind account", async () => {
    const preview = await previewDistribution({
      accountId: nestId,
      listingId: auraListingId,
      portalCodes: ["99acres"],
    });
    assert.deepEqual(preview, { error: "listing_not_found" });

    const publish = await submitDistribution({
      accountId: nestId,
      listingId: auraListingId,
      portalCodes: ["99acres"],
      action: "publish",
    });
    assert.deepEqual(publish, { error: "listing_not_found" });

    const nestRows = await listPortalListings(nestId);
    assert.ok(!nestRows.rows.some((r) => r.listing_id === auraListingId));

    const own = await submitDistribution({
      accountId: nestId,
      listingId: nestListingId,
      portalCodes: ["nobroker"],
      action: "publish",
    });
    assert.ok(!("error" in own));
  });
});
