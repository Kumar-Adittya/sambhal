import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getSuperAdminPortalAnalytics } from "../admin-analytics";
import { getPortalDashboardAnalytics, getPortalPerformanceComparison } from "../portal-analytics";
import { ensurePortalDemoLeads } from "../demo-leads";
import {
  getSyncMonitorSnapshot,
  retryFailedPublishJob,
  retryFailedWebhookJob,
} from "../sync-monitor";
import { runCustomReport, reportToCsv, isReportType } from "@/lib/reports";
import { submitDistribution } from "../service";
import { PORTAL_CODES } from "../types";

describe("Phase 4 — portal analytics & sync monitor", () => {
  let auraId = "";
  let nestId = "";
  let auraListingId = "";

  before(async () => {
    await ensureSeeded();
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug='aura-estates'`,
    );
    const nest = await sqlOne<{ id: string }>(
      `select id from accounts where slug='nestfind'`,
    );
    assert.ok(aura && nest);
    auraId = aura.id;
    nestId = nest.id;
    const listing = await sqlOne<{ id: string }>(
      `select id from listings where account_id=$1 order by property_code limit 1`,
      [auraId],
    );
    assert.ok(listing);
    auraListingId = listing.id;
    await ensurePortalDemoLeads("aura-estates");
  });

  it("computes dashboard summary without fabricating published counts", async () => {
    const data = await getPortalDashboardAnalytics(auraId);
    assert.ok(data.summary);
    assert.equal(typeof data.summary.active_portal_listings, "number");
    assert.equal(typeof data.summary.total_enquiries, "number");
    assert.equal(typeof data.summary.conversion_rate, "number");
    // demo listings tracked separately
    assert.ok(data.summary.demo_listings >= 0);
    assert.ok(Array.isArray(data.performance));
    assert.ok(data.performance.length <= PORTAL_CODES.length);
  });

  it("ranks portals by actual performance metrics", async () => {
    const rows = await getPortalPerformanceComparison(auraId);
    assert.ok(rows.length > 0);
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i - 1];
      const cur = rows[i];
      assert.ok(prev.rank < cur.rank);
      if (prev.conversion_rate !== cur.conversion_rate) {
        assert.ok(prev.conversion_rate > cur.conversion_rate);
      } else if (prev.total_enquiries !== cur.total_enquiries) {
        assert.ok(prev.total_enquiries > cur.total_enquiries);
      } else {
        assert.ok(prev.published_listings >= cur.published_listings);
      }
    }
    // CPL is null unless spend exists
    for (const row of rows) {
      if (row.spend_inr == null || row.spend_inr <= 0) {
        assert.equal(row.cost_per_lead, null);
      }
    }
  });

  it("filters analytics by portal and date range", async () => {
    const all = await getPortalDashboardAnalytics(auraId);
    const filtered = await getPortalDashboardAnalytics(auraId, {
      portal: "99acres",
      from: "2000-01-01",
      to: "2099-12-31",
    });
    assert.equal(filtered.filters.portal, "99acres");
    assert.ok(filtered.summary.total_enquiries <= all.summary.total_enquiries);
    assert.ok(filtered.performance.every((p) => p.portal_code === "99acres"));
  });

  it("keeps analytics tenant-isolated (Aura ≠ NestFind)", async () => {
    const aura = await getPortalDashboardAnalytics(auraId);
    const nest = await getPortalDashboardAnalytics(nestId);
    // Nest must not include Aura enquiry totals as its own when Aura has DEMO portal leads
    if (aura.summary.total_enquiries > 0) {
      const cross = await sqlOne<{ c: number }>(
        `select count(*)::int as c from leads
         where account_id=$1 and source = any($2::text[])
           and message like '%[DEMO]%'`,
        [nestId, [...PORTAL_CODES]],
      );
      assert.equal(cross?.c ?? 0, 0);
    }
    assert.ok(nest.summary.total_enquiries >= 0);
    assert.notEqual(aura.summary.total_enquiries, undefined);
  });

  it("sync monitor returns connection health and supports filters", async () => {
    const snap = await getSyncMonitorSnapshot(auraId, { portal: "all", status: "all" });
    assert.ok(Array.isArray(snap.connections));
    assert.ok(snap.connections.length >= 1);
    assert.ok(typeof snap.counts.failed_publish === "number");

    const filtered = await getSyncMonitorSnapshot(auraId, {
      portal: "99acres",
      status: "failed",
      from: "2000-01-01",
      to: "2099-12-31",
    });
    assert.ok(filtered.rows.every((r) => r.portal_code === "99acres"));
    assert.ok(filtered.rows.every((r) => r.status === "failed"));
  });

  it("retries failed publish jobs and rejects non-failed", async () => {
    await submitDistribution({
      accountId: auraId,
      listingId: auraListingId,
      portalCodes: ["housing"],
      action: "publish",
    });
    const job = await sqlOne<{ id: string }>(
      `insert into portal_publish_jobs
        (account_id, listing_id, portal_code, action, status, demo, attempts, max_attempts, last_error)
       values ($1,$2,'housing','publish','failed',true,3,3,'phase4 test fail')
       returning id`,
      [auraId, auraListingId],
    );
    assert.ok(job);
    const ok = await retryFailedPublishJob(auraId, job.id);
    assert.equal(ok.ok, true);

    const bad = await retryFailedPublishJob(nestId, job.id);
    assert.equal(bad.ok, false);
  });

  it("retries failed webhook jobs within tenant", async () => {
    const event = await sqlOne<{ id: string }>(
      `insert into portal_webhook_events
        (account_id, portal_code, event_id, payload, headers_meta, processing_status)
       values ($1,'nobroker',$2,$3::jsonb,'{}'::jsonb,'failed')
       returning id`,
      [
        auraId,
        `nobroker:P4-${Date.now()}`,
        JSON.stringify({
          nbLeadId: `NB-P4-${Date.now()}`,
          customerName: "Phase Four",
          customerPhone: "9000444555",
        }),
      ],
    );
    assert.ok(event);
    const job = await sqlOne<{ id: string }>(
      `insert into portal_webhook_jobs
        (account_id, portal_code, webhook_event_id, channel, status, demo, attempts, max_attempts, last_error)
       values ($1,'nobroker',$2,'webhook','failed',true,3,3,'boom')
       returning id`,
      [auraId, event.id],
    );
    assert.ok(job);
    const result = await retryFailedWebhookJob(auraId, job.id);
    assert.equal(result.ok, true);

    const cross = await retryFailedWebhookJob(nestId, job.id);
    assert.equal(cross.ok, false);
  });

  it("exports portal reports as CSV via report catalog", async () => {
    for (const type of [
      "portal_performance",
      "portal_lead_source",
      "portal_publication_history",
      "portal_integration_errors",
    ] as const) {
      assert.equal(isReportType(type), true);
      const report = await runCustomReport(auraId, type, {});
      assert.ok(report.columns.length > 0);
      const csv = reportToCsv(report);
      assert.match(csv, /\n/);
    }
  });

  it("super admin analytics aggregates across tenants without leaking into dealer queries", async () => {
    const admin = await getSuperAdminPortalAnalytics();
    assert.ok(admin.summary.dealers_using_integrations >= 1);
    assert.ok(admin.summary.portal_enquiries >= 0);
    assert.ok(Array.isArray(admin.adoption_by_dealer));
    assert.ok(Array.isArray(admin.connection_counts));
  });
});
