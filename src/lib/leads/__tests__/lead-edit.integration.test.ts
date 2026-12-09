import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "../../db";
import { createManualLead } from "../manage";
import { describeChange, diffLeadDetails, updateLeadDetails, type EditableLead } from "../edit";

const actor = { id: null, name: "Test Admin" };
let seq = 0;
/** Fictional demo numbers only. */
function fakeMobile() {
  seq += 1;
  return `9100000${String(80000 + seq).padStart(5, "0")}`;
}

const base: EditableLead = {
  name: "Ravi",
  mobile: "9100000111111",
  whatsapp_number: "9100000111111",
  email: null,
  interested_type: null,
  preferred_location: null,
  budget_min: null,
  budget_max: 8_000_000,
  intent: "buy",
  source: "manual",
  external_lead_id: null,
  message: null,
  listing_id: null,
  consent: true,
};

describe("lead edit diff", () => {
  it("lists only changed fields, treating empty WhatsApp as same as mobile", () => {
    assert.deepEqual(diffLeadDetails(base, { ...base, whatsapp_number: null }), []);
    const changes = diffLeadDetails(base, { ...base, name: "Ravi Sharma", budget_max: 9_000_000 });
    assert.deepEqual(changes.map((c) => c.field), ["name", "budget_max"]);
    assert.equal(describeChange(changes[0]!), "Name: Ravi → Ravi Sharma");
    assert.equal(describeChange(changes[1]!), "Budget up to: ₹80,00,000 → ₹90,00,000");
    // DB returns numerics as strings; that must not count as a change.
    assert.deepEqual(diffLeadDetails({ ...base, budget_max: "8000000.00" as unknown as number }, base), []);
  });
});

describe("lead edit (PGlite)", () => {
  let accountId = "";
  let otherAccountId = "";
  let listingId = "";

  before(async () => {
    await ensureSeeded();
    accountId = (await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`))!.id;
    otherAccountId = (await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`))!.id;
    listingId = (await sqlOne<{ id: string }>(
      `select id from listings where account_id=$1 and property_code is not null limit 1`,
      [accountId],
    ))!.id;
  });

  async function newLead(extra: Record<string, unknown> = {}) {
    const r = await createManualLead({
      accountId,
      raw: { name: "Edit Me", mobile: fakeMobile(), consent: true, status: "interested", ...extra },
      actor,
    });
    assert.ok(r.ok);
    return r.id;
  }

  it("saves changes, keeps the stage, and logs old → new on the timeline", async () => {
    const id = await newLead({ budget_min: "50 lakh" });
    const mobile = fakeMobile();
    const r = await updateLeadDetails({
      accountId,
      leadId: id,
      raw: {
        name: "Edited Name",
        mobile,
        email: "Edited@Example.com",
        budget_min: "60 lakh",
        budget_max: "1 cr",
        intent: "rent",
        preferred_location: "Sector 54",
        listing_id: listingId,
        consent: true,
        source: "99acres",
        status: "won", // ignored: stage is not edited here
      },
      actor,
    });
    assert.ok(r.ok);
    const row = await sqlOne<Record<string, unknown>>(`select * from leads where id=$1`, [id]);
    assert.equal(row!.name, "Edited Name");
    assert.equal(row!.mobile, mobile);
    assert.equal(row!.whatsapp_number, mobile, "WhatsApp follows the new mobile");
    assert.equal(row!.email, "edited@example.com");
    assert.equal(Number(row!.budget_max), 10_000_000);
    assert.equal(row!.listing_id, listingId);
    assert.equal(row!.status, "interested");
    assert.equal(row!.source, "99acres");

    const act = await sqlOne<{ body: string; meta: { changes: { field: string }[] } }>(
      `select body, meta from lead_activities where lead_id=$1 and activity_type='details_edited'`,
      [id],
    );
    assert.ok(act);
    assert.match(act.body, /Changed by Test Admin/);
    assert.match(act.body, /Name: Edit Me → Edited Name/);
    assert.match(act.body, /Budget from: ₹50,00,000 → ₹60,00,000/);
    assert.match(act.body, /Property: empty → /);
    assert.ok(act.meta.changes.some((c) => c.field === "mobile"));

    const again = await updateLeadDetails({ accountId, leadId: id, raw: { ...row, budget_min: "60 lakh", budget_max: "1 cr" }, actor });
    assert.ok(again.ok && again.changes.length === 0, "saving without changes logs nothing");
    const count = await sql(`select id from lead_activities where lead_id=$1 and activity_type='details_edited'`, [id]);
    assert.equal(count.length, 1);
  });

  it("uses the Add lead rules and refuses other tenants' data", async () => {
    const id = await newLead();
    const bad = await updateLeadDetails({ accountId, leadId: id, raw: { name: "", mobile: "12", consent: false }, actor });
    assert.ok(!bad.ok && bad.status === 400 && bad.errors.name && bad.errors.mobile && bad.errors.consent);

    const foreignListing = await sqlOne<{ id: string }>(`select id from listings where account_id=$1 limit 1`, [otherAccountId]);
    const foreign = await updateLeadDetails({
      accountId,
      leadId: id,
      raw: { name: "X", mobile: fakeMobile(), consent: true, listing_id: foreignListing!.id },
      actor,
    });
    assert.ok(!foreign.ok && foreign.status === 400 && foreign.errors.listing_id);

    const otherTenant = await updateLeadDetails({ accountId: otherAccountId, leadId: id, raw: { name: "X", mobile: fakeMobile(), consent: true }, actor });
    assert.ok(!otherTenant.ok && otherTenant.status === 404);
  });

  it("stops on a new number that another lead has, unless saved anyway", async () => {
    const taken = fakeMobile();
    await newLead({ mobile: taken, name: "Owner Of Number" });
    const id = await newLead();
    const row = (await sqlOne<{ mobile: string }>(`select mobile from leads where id=$1`, [id]))!;

    const blocked = await updateLeadDetails({ accountId, leadId: id, raw: { name: "Edit Me", mobile: taken.replace(/^91(\d{5})/, "+91 $1 "), consent: true }, actor });
    assert.ok(!blocked.ok && blocked.status === 409 && "duplicates" in blocked && blocked.duplicates.length > 0);
    const unchanged = (await sqlOne<{ mobile: string }>(`select mobile from leads where id=$1`, [id]))!;
    assert.equal(unchanged.mobile, row.mobile);

    const forced = await updateLeadDetails({
      accountId,
      leadId: id,
      raw: { name: "Edit Me", mobile: taken, consent: true },
      actor,
      allowDuplicate: true,
    });
    assert.ok(forced.ok);

    // An existing duplicate must not block fixing another field.
    const nameFix = await updateLeadDetails({ accountId, leadId: id, raw: { name: "Fixed", mobile: taken, consent: true }, actor });
    assert.ok(nameFix.ok && nameFix.changes.map((c) => c.field).join() === "name");
  });
});
