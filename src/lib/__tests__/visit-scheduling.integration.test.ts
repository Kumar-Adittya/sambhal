import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sqlOne } from "../db";
import { getDashboardKpis, getVisits } from "../queries";
import { parseVisitTime, scheduleLeadVisit } from "../visit-scheduling";

describe("visit scheduling", () => {
  let accountId = "";
  let otherAccountId = "";
  let leadId = "";
  let listingId = "";
  let otherListingId = "";

  before(async () => {
    await ensureSeeded();
    const acct = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    const other = await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`);
    assert.ok(acct && other);
    accountId = acct.id;
    otherAccountId = other.id;
    const lead = await sqlOne<{ id: string }>(
      `insert into leads (account_id, name, mobile, source, status, consent)
       values ($1,'Visit Test','910000099001','website','new',true) returning id`,
      [accountId],
    );
    leadId = lead!.id;
    listingId = (await sqlOne<{ id: string }>(`select id from listings where account_id=$1 limit 1`, [
      accountId,
    ]))!.id;
    otherListingId = (await sqlOne<{ id: string }>(
      `select id from listings where account_id=$1 limit 1`,
      [otherAccountId],
    ))!.id;
  });

  it("reads datetime-local values as IST and keeps explicit offsets", () => {
    assert.equal(parseVisitTime("2026-12-09T15:00"), "2026-12-09T09:30:00.000Z");
    assert.equal(parseVisitTime("2026-12-09T09:30:00.000Z"), "2026-12-09T09:30:00.000Z");
    assert.equal(parseVisitTime("not a date"), null);
    assert.equal(parseVisitTime(""), null);
  });

  it("creates a linked visit, then reschedules the same one", async () => {
    const at1 = new Date(Date.now() + 2 * 86400000).toISOString();
    const first = await scheduleLeadVisit({ accountId, leadId, scheduledAt: at1, listingId });
    assert.ok(first?.created);

    const at2 = new Date(Date.now() + 3 * 86400000).toISOString();
    const second = await scheduleLeadVisit({ accountId, leadId, scheduledAt: at2 });
    assert.equal(second?.id, first?.id);
    assert.equal(second?.created, false);

    const row = await sqlOne<{ scheduled_at: Date; listing_id: string; lead_id: string; customer_name: string }>(
      `select scheduled_at, listing_id, lead_id, customer_name from visits where id=$1`,
      [first!.id],
    );
    assert.equal(new Date(row!.scheduled_at).toISOString(), at2);
    assert.equal(row!.listing_id, listingId);
    assert.equal(row!.lead_id, leadId);
    assert.equal(row!.customer_name, "Visit Test");

    const visits = await getVisits(accountId);
    assert.ok(visits.some((v) => v.id === first!.id && v.status === "scheduled"));
  });

  it("never links another tenant's listing or lead", async () => {
    const at = new Date(Date.now() + 86400000).toISOString();
    const v = await scheduleLeadVisit({
      accountId,
      leadId,
      scheduledAt: at,
      listingId: otherListingId,
    });
    const row = await sqlOne<{ listing_id: string | null }>(`select listing_id from visits where id=$1`, [
      v!.id,
    ]);
    assert.equal(row!.listing_id, listingId, "foreign listing ignored, existing kept");
    const cross = await scheduleLeadVisit({ accountId: otherAccountId, leadId, scheduledAt: at });
    assert.equal(cross, null);
  });

  it("counts only today-onwards scheduled visits on the dashboard", async () => {
    const before = (await getDashboardKpis(accountId)).visits_scheduled;
    const stale = await sqlOne<{ id: string }>(
      `insert into visits (account_id, customer_name, customer_phone, scheduled_at, status)
       values ($1,'Old Visit','910000099002', now() - interval '10 days','scheduled') returning id`,
      [accountId],
    );
    assert.ok(stale);
    assert.equal((await getDashboardKpis(accountId)).visits_scheduled, before);
  });
});
