import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensurePortalIntegrations } from "@/lib/seed";
import {
  buildDistributionExport,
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
      assert.notEqual(row.validation.preview, null);
    }
    const strategies = preview.previews.map((p) => p.strategy).sort();
    assert.deepEqual(strategies, ["csv_export", "manual", "xml_feed"].sort());
  });

  it("publishes in demo as demo_simulated and never published", async () => {
    const result = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing", "magicbricks"],
      action: "publish",
    });
    assert.ok(!("error" in result));
    if ("error" in result) return;
    assert.equal(result.results.length, 2);
    for (const row of result.results) {
      assert.equal(row.status, "demo_simulated");
      assert.equal(row.demo, true);
      assert.notEqual(row.status, "published");
      assert.match(row.status_label, /Demo Mode/i);
    }

    const rows = await listPortalListings(auraId);
    const matched = rows.filter(
      (r) =>
        r.listing_id === auraListingId &&
        (r.portal_code === "housing" || r.portal_code === "magicbricks"),
    );
    assert.ok(matched.length >= 2);
    assert.ok(matched.every((r) => r.status === "demo_simulated"));
  });

  it("supports update, retry, and delist without inventing live published status", async () => {
    const update = await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "update",
    });
    assert.ok(!("error" in update));
    if ("error" in update) return;
    assert.equal(update.results[0]?.status, "demo_simulated");

    // Force a failed row then retry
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
    assert.notEqual(delist.results[0]?.status, "published");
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
    assert.ok(!nestRows.some((r) => r.listing_id === auraListingId));

    // NestFind can still distribute its own listing
    const own = await submitDistribution({
      accountId: nestId,
      listingId: nestListingId,
      portalCodes: ["nobroker"],
      action: "publish",
    });
    assert.ok(!("error" in own));
  });
});
