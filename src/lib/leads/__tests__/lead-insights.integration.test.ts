import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sqlOne } from "../../db";
import { searchLeads, type LeadListFilters } from "../../queries";
import { LEAD_BREAKDOWNS, getLeadBreakdown } from "../insights";

/**
 * Every Insights number must equal the Leads list you land on when you click
 * it, so the drill-down never shows a different count than the matrix.
 */
describe("Leads › Insights numbers match their drill-down lists", () => {
  let accountId = "";
  before(async () => {
    await ensureSeeded();
    accountId = (await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`))!.id;
  });

  const count = async (f: LeadListFilters) =>
    (await searchLeads(accountId, { ...f, page: 1, pageSize: 1 })).total;

  for (const by of LEAD_BREAKDOWNS) {
    it(`${by}: totals and each metric`, async () => {
      const rows = await getLeadBreakdown(accountId, by);
      assert.ok(rows.length > 0, "seeded account has leads");
      const all = await count({});
      assert.equal(
        rows.reduce((s, r) => s + r.total, 0),
        all,
        "groups add up to the current (not archived) lead count",
      );
      for (const r of rows) {
        const group: LeadListFilters =
          by === "agent"
            ? { agent: r.key ?? "unassigned" }
            : by === "property"
              ? { listing: r.key ?? "none" }
              : { source: r.key ?? undefined };
        if (by === "portal" && !r.key) continue;
        assert.equal(await count(group), r.total, `${by} ${r.key} total`);
        assert.equal(await count({ ...group, show: "open" }), r.open, `${by} ${r.key} open`);
        assert.equal(await count({ ...group, show: "overdue" }), r.overdue, `${by} ${r.key} overdue`);
        assert.equal(await count({ ...group, show: "visit" }), r.visits, `${by} ${r.key} visits`);
        assert.equal(await count({ ...group, show: "lost" }), r.lost, `${by} ${r.key} lost`);
        assert.equal(await count({ ...group, status: "converted" }), r.converted, `${by} ${r.key} converted`);
        assert.ok(r.open <= r.total && r.overdue <= r.open);
      }
    });
  }
});
