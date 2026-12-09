import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "../../db";
import { getAgentMetrics, getLeadSummary, searchLeads } from "../../queries";
import { checkHeaders, parseCsv, sampleCsv, toCsv } from "../csv";
import { parseBudget, phoneKey, validateLeadInput } from "../lead-input";
import {
  archiveStaleLostLeads,
  commitLeadImport,
  createManualLead,
  deleteArchivedLead,
  findDuplicateLeads,
  mergeLeads,
  previewLeadImport,
  reactivateLead,
} from "../manage";

const actor = { id: null, name: "Test Admin" };
let seq = 0;
/** Fictional demo numbers only: +91 then a 0-leading national number. */
function fakeMobile() {
  seq += 1;
  return `9100000${String(70000 + seq).padStart(5, "0")}`;
}

describe("lead input rules (shared by form, CSV and server)", () => {
  it("requires name, a 10+ digit mobile and consent", () => {
    const r = validateLeadInput({});
    assert.equal(r.ok, false);
    assert.ok(!r.ok && r.errors.name && r.errors.mobile && r.errors.consent);

    const short = validateLeadInput({ name: "A", mobile: "12345", consent: true });
    assert.ok(!short.ok && short.errors.mobile);

    const ok = validateLeadInput({ name: " Ravi ", mobile: "+91 00000 12345", consent: true });
    assert.ok(ok.ok);
    assert.equal(ok.value.name, "Ravi");
    assert.equal(ok.value.mobile, "910000012345");
    assert.equal(ok.value.status, "new");
    assert.equal(ok.value.source, "manual");
  });

  it("checks optional fields only when filled", () => {
    const r = validateLeadInput({
      name: "A",
      mobile: "9100000123456",
      consent: "yes",
      email: "bad",
      budget_min: "2 cr",
      budget_max: "50 lakh",
      intent: "steal",
      status: "won",
    });
    assert.ok(!r.ok);
    assert.ok(r.errors.email && r.errors.budget_max && r.errors.intent && r.errors.status);
    assert.equal(parseBudget("80 lakh"), 8_000_000);
    assert.equal(parseBudget("1.2 cr"), 12_000_000);
    assert.equal(parseBudget("45,00,000"), 4_500_000);
    assert.ok(Number.isNaN(parseBudget("lots")));
    assert.equal(phoneKey("+91 00000 12345"), "0000012345");
    assert.equal(phoneKey("0000012345"), "0000012345");
  });

  it("uses the import-screen consent when the row leaves it empty", () => {
    assert.ok(validateLeadInput({ name: "A", mobile: "9100000111111" }, { consentDefault: true }).ok);
    const no = validateLeadInput({ name: "A", mobile: "9100000111111", consent: "no" }, { consentDefault: true });
    assert.ok(!no.ok && no.errors.consent);
  });
});

describe("csv helpers", () => {
  it("parses quotes, commas, CRLF and BOM; maps header aliases", () => {
    const rows = parseCsv('﻿Full Name,Phone,Notes\r\n"Shah, Amit",9100000123,"said ""call later"""\r\n\r\n');
    assert.deepEqual(rows, [["Full Name", "Phone", "Notes"], ["Shah, Amit", "9100000123", 'said "call later"']]);
    const h = checkHeaders(rows[0]!);
    assert.deepEqual(h.columns, ["name", "mobile", "message"]);
    assert.deepEqual(h.missingRequired, []);
    assert.deepEqual(checkHeaders(["email"]).missingRequired, ["name", "mobile"]);
  });

  it("neutralises formula cells on export and the sample matches the columns", () => {
    assert.equal(toCsv([["=HYPERLINK()", "+91 00000 1"]]), "'=HYPERLINK(),+91 00000 1\r\n");
    const sample = parseCsv(sampleCsv());
    assert.deepEqual(checkHeaders(sample[0]!).unknown, []);
    assert.equal(sample.length, 3);
  });
});

describe("lead management (PGlite)", () => {
  let accountId = "";
  let otherAccountId = "";
  let agentId = "";
  let listingId = "";
  let propertyCode = "";

  before(async () => {
    await ensureSeeded();
    accountId = (await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`))!.id;
    otherAccountId = (await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`))!.id;
    const agent = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 and active=true limit 1`,
      [accountId],
    );
    agentId = agent!.id;
    const listing = await sqlOne<{ id: string; property_code: string }>(
      `select id, property_code from listings where account_id=$1 and property_code is not null limit 1`,
      [accountId],
    );
    listingId = listing!.id;
    propertyCode = listing!.property_code;
  });

  it("creates a manual lead with property + agent and rejects bad input server-side", async () => {
    const bad = await createManualLead({ accountId, raw: { name: "", mobile: "12" }, actor });
    assert.ok(!bad.ok && bad.status === 400 && bad.errors.name && bad.errors.mobile && bad.errors.consent);

    const otherListing = await sqlOne<{ id: string }>(`select id from listings where account_id=$1 limit 1`, [otherAccountId]);
    const foreign = await createManualLead({
      accountId,
      raw: { name: "X", mobile: fakeMobile(), consent: true, listing_id: otherListing!.id },
      actor,
    });
    assert.ok(!foreign.ok && foreign.status === 400 && foreign.errors.listing_id, "other tenant's property is refused");

    const mobile = fakeMobile();
    const created = await createManualLead({
      accountId,
      raw: { name: "Manual One", mobile, consent: true, listing_id: listingId, assigned_to_user_id: agentId, budget_max: "1 cr" },
      actor,
    });
    assert.ok(created.ok);
    const row = await sqlOne<{ listing_id: string; assigned_to_user_id: string; budget_max: string; source: string }>(
      `select listing_id, assigned_to_user_id, budget_max, source from leads where id=$1`,
      [created.id],
    );
    assert.equal(row!.listing_id, listingId);
    assert.equal(row!.assigned_to_user_id, agentId);
    assert.equal(Number(row!.budget_max), 10_000_000);
    assert.equal(row!.source, "manual");

    // Without a property is fine.
    const noProp = await createManualLead({ accountId, raw: { name: "No Property", mobile: fakeMobile(), consent: true }, actor });
    assert.ok(noProp.ok);
  });

  it("flags duplicates by phone (any format), email and portal id; can add anyway", async () => {
    const mobile = fakeMobile();
    const first = await createManualLead({
      accountId,
      raw: { name: "Dup Source", mobile, email: "Dup@Example.com", external_lead_id: "EXT-DUP-1", consent: true },
      actor,
    });
    assert.ok(first.ok);
    const formatted = `+91 ${mobile.slice(2, 7)} ${mobile.slice(7)}`;
    const again = await createManualLead({ accountId, raw: { name: "Dup Again", mobile: formatted, consent: true }, actor });
    assert.ok(!again.ok && again.status === 409);
    assert.equal(again.duplicates[0]!.id, first.id);
    assert.deepEqual(again.duplicates[0]!.reasons, ["phone"]);

    const byEmail = await findDuplicateLeads(accountId, { email: "dup@example.com" });
    assert.ok(byEmail.some((d) => d.id === first.id && d.reasons.includes("email")));
    const byExt = await findDuplicateLeads(accountId, { external_lead_id: "EXT-DUP-1" });
    assert.ok(byExt.some((d) => d.id === first.id));
    assert.equal((await findDuplicateLeads(otherAccountId, { mobile })).length, 0, "tenant isolated");

    const forced = await createManualLead({
      accountId,
      raw: { name: "Dup Again", mobile: formatted, consent: true },
      actor,
      allowDuplicate: true,
    });
    assert.ok(forced.ok);
  });

  it("previews a CSV with valid / invalid / duplicate rows and imports only valid ones", async () => {
    const existing = fakeMobile();
    await createManualLead({ accountId, raw: { name: "Already Here", mobile: existing, consent: true }, actor });
    const fresh1 = fakeMobile();
    const fresh2 = fakeMobile();
    const csv = toCsv([
      ["Name", "Mobile", "Email", "property_code", "agent_email", "Budget up to"],
      ["Csv Valid", fresh1, "", propertyCode, "", "90 lakh"],
      ["", fresh2, "", "", "", ""], // missing name
      ["Csv Dup Db", existing, "", "", "", ""], // duplicate of DB lead
      ["Csv Valid Two", fresh2, "bad-email", "", "", ""], // invalid email
      ["Csv In File", fresh1, "", "", "", ""], // duplicate of row 2
      ["Csv Bad Prop", fakeMobile(), "", "NOPE-404", "", ""],
      ["Csv Bad Agent", fakeMobile(), "", "", "nobody@example.com", ""],
    ]);

    const noConsent = await previewLeadImport(accountId, csv, { consentConfirmed: false });
    assert.ok(noConsent.ok);
    assert.equal(noConsent.summary.valid, 0, "no consent → nothing valid");

    const preview = await previewLeadImport(accountId, csv, { consentConfirmed: true });
    assert.ok(preview.ok);
    assert.deepEqual(preview.summary, { total: 7, valid: 1, invalid: 4, duplicate: 2 });
    const byRow = new Map(preview.rows.map((r) => [r.row, r]));
    assert.equal(byRow.get(2)!.status, "valid");
    assert.equal(byRow.get(3)!.status, "invalid");
    assert.equal(byRow.get(4)!.status, "duplicate");
    assert.equal(byRow.get(6)!.status, "duplicate");
    assert.ok(byRow.get(6)!.duplicateOf?.inFile);
    assert.ok(byRow.get(7)!.errors[0]!.includes("NOPE-404"));

    const before = await sqlOne<{ c: number }>(`select count(*)::int c from leads where account_id=$1`, [accountId]);
    const result = await commitLeadImport({
      accountId,
      csvText: csv,
      consentConfirmed: true,
      includeDuplicates: false,
      actor,
      fileName: "test.csv",
    });
    assert.ok(result.ok);
    assert.equal(result.imported, 1);
    assert.equal(result.skippedInvalid, 4);
    assert.equal(result.skippedDuplicates, 2);
    const after = await sqlOne<{ c: number }>(`select count(*)::int c from leads where account_id=$1`, [accountId]);
    assert.equal(after!.c - before!.c, 1);
    const lead = await sqlOne<{ listing_id: string }>(`select listing_id from leads where id=$1`, [result.leadIds[0]]);
    assert.equal(lead!.listing_id, listingId);

    // Re-importing the same file now finds the imported row as a duplicate.
    const again = await previewLeadImport(accountId, csv, { consentConfirmed: true });
    assert.equal(again.summary.valid, 0);
  });

  it("rejects files with missing required columns and imports nothing", async () => {
    const preview = await previewLeadImport(accountId, "email\nx@example.com\n", { consentConfirmed: true });
    assert.equal(preview.ok, false);
    assert.match(preview.fileError!, /name, mobile/);
    const commit = await commitLeadImport({
      accountId,
      csvText: "email\nx@example.com\n",
      consentConfirmed: true,
      includeDuplicates: true,
      actor,
    });
    assert.equal(commit.ok, false);
  });

  it("tracks when a lead became lost and archives only after 90 days in that state", async () => {
    const created = await createManualLead({ accountId, raw: { name: "Archive Me", mobile: fakeMobile(), consent: true }, actor });
    assert.ok(created.ok);
    const id = created.id;
    // Lead is 200 days old but only now becomes lost.
    await sql(`update leads set created_at = now() - interval '200 days' where id=$1`, [id]);
    await sql(`update leads set status='lost' where id=$1`, [id]);
    const lostAt = (await sqlOne<{ lost_at: Date }>(`select lost_at from leads where id=$1`, [id]))!.lost_at;
    assert.ok(lostAt && Date.now() - new Date(lostAt).getTime() < 60_000, "lost_at set by trigger on entry");

    // Creation date doesn't matter: not archived yet.
    await archiveStaleLostLeads({ accountId });
    assert.equal((await sqlOne<{ a: Date | null }>(`select archived_at a from leads where id=$1`, [id]))!.a, null);

    // 89 days later: still not archived. 90 days later: archived.
    await archiveStaleLostLeads({ accountId, now: new Date(new Date(lostAt).getTime() + 89 * 86400000) });
    assert.equal((await sqlOne<{ a: Date | null }>(`select archived_at a from leads where id=$1`, [id]))!.a, null);
    const res = await archiveStaleLostLeads({ accountId, now: new Date(new Date(lostAt).getTime() + 90 * 86400000 + 1000) });
    assert.ok(res.archived >= 1);
    const row = await sqlOne<{ archived_at: Date; archive_reason: string }>(
      `select archived_at, archive_reason from leads where id=$1`,
      [id],
    );
    assert.ok(row!.archived_at);
    assert.equal(row!.archive_reason, "auto_lost_90d");
    const act = await sqlOne<{ c: number }>(
      `select count(*)::int c from lead_activities where lead_id=$1 and activity_type='archived'`,
      [id],
    );
    assert.equal(act!.c, 1);

    // Hidden from the main list and counts, visible in the archive view.
    const main = await searchLeads(accountId, { q: "Archive Me", page: 1, pageSize: 50 });
    assert.equal(main.rows.length, 0);
    const arch = await searchLeads(accountId, { q: "Archive Me", archived: true, page: 1, pageSize: 50 });
    assert.equal(arch.rows.length, 1);
    assert.ok((await getLeadSummary(accountId)).archived >= 1);

    // Leaving lost and coming back resets the clock.
    await reactivateLead({ accountId, leadId: id, actor });
    const back = await sqlOne<{ archived_at: Date | null; status: string; lost_at: Date | null }>(
      `select archived_at, status, lost_at from leads where id=$1`,
      [id],
    );
    assert.equal(back!.archived_at, null);
    assert.equal(back!.status, "follow_up_required");
    assert.equal(back!.lost_at, null);
    const reAct = await reactivateLead({ accountId, leadId: id, actor });
    assert.ok(!reAct.ok && reAct.status === 409);
    const badStatus = await reactivateLead({ accountId, leadId: id, status: "lost", actor });
    assert.ok(!badStatus.ok && badStatus.status === 400);
  });

  it("treats legacy Not Interested as lost and never archives converted leads", async () => {
    const a = await createManualLead({ accountId, raw: { name: "Not Int", mobile: fakeMobile(), consent: true }, actor });
    const b = await createManualLead({ accountId, raw: { name: "Won Deal", mobile: fakeMobile(), consent: true, status: "converted" }, actor });
    assert.ok(a.ok && b.ok);
    await sql(`update leads set status='not_interested' where id=$1`, [a.id]);
    await sql(`update leads set lost_at = now() - interval '91 days' where id=$1`, [a.id]);
    await sql(`update leads set updated_at = now() - interval '400 days' where id=$1`, [b.id]);
    await archiveStaleLostLeads({ accountId });
    const rows = await sql<{ id: string; archived_at: Date | null }>(
      `select id, archived_at from leads where id = any($1::uuid[])`,
      [[a.id, b.id]],
    );
    assert.ok(rows.find((r) => r.id === a.id)!.archived_at);
    assert.equal(rows.find((r) => r.id === b.id)!.archived_at, null);
  });

  it("deletes only archived leads, with name confirmation, keeping related records", async () => {
    const c = await createManualLead({ accountId, raw: { name: "Delete Me", mobile: fakeMobile(), consent: true }, actor });
    assert.ok(c.ok);
    const visit = await sqlOne<{ id: string }>(
      `insert into visits (account_id, lead_id, customer_name, customer_phone, scheduled_at, status)
       values ($1,$2,'Delete Me','910000000000', now(), 'completed') returning id`,
      [accountId, c.id],
    );
    const notArchived = await deleteArchivedLead({ accountId, leadId: c.id, confirmName: "Delete Me", actor });
    assert.ok(!notArchived.ok && notArchived.status === 409);

    await sql(`update leads set status='lost', archived_at=now(), archive_reason='auto_lost_90d' where id=$1`, [c.id]);
    const wrongName = await deleteArchivedLead({ accountId, leadId: c.id, confirmName: "someone", actor });
    assert.ok(!wrongName.ok && wrongName.status === 400);
    const otherTenant = await deleteArchivedLead({ accountId: otherAccountId, leadId: c.id, confirmName: "Delete Me", actor });
    assert.ok(!otherTenant.ok && otherTenant.status === 404);

    const done = await deleteArchivedLead({ accountId, leadId: c.id, confirmName: "delete me", actor });
    assert.ok(done.ok);
    assert.equal(await sqlOne(`select id from leads where id=$1`, [c.id]), null);
    const v = await sqlOne<{ lead_id: string | null }>(`select lead_id from visits where id=$1`, [visit!.id]);
    assert.equal(v!.lead_id, null, "visit kept, unlinked");
    const audit = await sqlOne<{ c: number }>(
      `select count(*)::int c from privacy_audit_logs where action='lead_deleted' and entity_id=$1`,
      [c.id],
    );
    assert.equal(audit!.c, 1);
  });

  it("merges duplicates: chosen values, moved history, no self / double merge", async () => {
    const m1 = fakeMobile();
    const keep = await createManualLead({
      accountId,
      raw: { name: "Keep Me", mobile: m1, consent: true, email: "keep@example.com" },
      actor,
    });
    const dupe = await createManualLead({
      accountId,
      raw: { name: "Keep Me Dup", mobile: m1, consent: true, preferred_location: "Sector 54", listing_id: listingId, budget_max: "2 cr" },
      actor,
      allowDuplicate: true,
    });
    assert.ok(keep.ok && dupe.ok);
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body) values ($1,$2,'note','Dup note')`,
      [accountId, dupe.id],
    );
    const campaign = await sqlOne<{ id: string }>(`select id from marketing_campaigns where account_id=$1 limit 1`, [accountId]);
    if (campaign) {
      await sql(
        `insert into campaign_audience (account_id, campaign_id, lead_id) values ($1,$2,$3),($1,$2,$4)`,
        [accountId, campaign.id, keep.id, dupe.id],
      );
    }

    const self = await mergeLeads({ accountId, keepId: keep.id, mergeId: keep.id, actor });
    assert.ok(!self.ok && self.status === 400);
    const foreign = await mergeLeads({ accountId: otherAccountId, keepId: keep.id, mergeId: dupe.id, actor });
    assert.ok(!foreign.ok && foreign.status === 404);

    const res = await mergeLeads({ accountId, keepId: keep.id, mergeId: dupe.id, choices: { name: "keep", budget_max: "merge" }, actor });
    assert.ok(res.ok, JSON.stringify(res));

    const k = await sqlOne<{ name: string; email: string; preferred_location: string; listing_id: string; budget_max: string }>(
      `select name, email, preferred_location, listing_id, budget_max from leads where id=$1`,
      [keep.id],
    );
    assert.equal(k!.name, "Keep Me");
    assert.equal(k!.email, "keep@example.com");
    assert.equal(k!.preferred_location, "Sector 54", "empty field filled from the duplicate");
    assert.equal(k!.listing_id, listingId, "property link kept");
    assert.equal(Number(k!.budget_max), 20_000_000);

    const notes = await sqlOne<{ c: number }>(
      `select count(*)::int c from lead_activities where lead_id=$1 and body='Dup note'`,
      [keep.id],
    );
    assert.equal(notes!.c, 1, "notes moved");
    if (campaign) {
      const aud = await sqlOne<{ c: number }>(
        `select count(*)::int c from campaign_audience where campaign_id=$1 and lead_id=$2`,
        [campaign.id, keep.id],
      );
      assert.equal(aud!.c, 1, "no duplicate audience row");
    }
    const merged = await sqlOne<{ archived_at: Date; archive_reason: string; merged_into_id: string }>(
      `select archived_at, archive_reason, merged_into_id from leads where id=$1`,
      [dupe.id],
    );
    assert.ok(merged!.archived_at, "merged lead kept, archived");
    assert.equal(merged!.archive_reason, "merged");
    assert.equal(merged!.merged_into_id, keep.id);
    const snap = await sqlOne<{ meta: { merged_values: { name: string } } }>(
      `select meta from lead_activities where lead_id=$1 and activity_type='merged'`,
      [keep.id],
    );
    assert.equal(snap!.meta.merged_values.name, "Keep Me Dup", "old values saved in history");

    const twice = await mergeLeads({ accountId, keepId: keep.id, mergeId: dupe.id, actor });
    assert.ok(!twice.ok && twice.status === 409);
    const reactivateMerged = await reactivateLead({ accountId, leadId: dupe.id, actor });
    assert.ok(!reactivateMerged.ok && reactivateMerged.status === 409);
    assert.equal((await findDuplicateLeads(accountId, { mobile: m1 })).length, 1, "merged row no longer a match");
  });

  it("agent numbers follow the list filters and status definitions", async () => {
    const tag = `AgentT${Date.now()}`;
    const mk = async (status: string, followUp?: string) => {
      const r = await createManualLead({
        accountId,
        raw: { name: `${tag} ${status}`, mobile: fakeMobile(), consent: true, status, assigned_to_user_id: agentId },
        actor,
      });
      assert.ok(r.ok);
      if (followUp) await sql(`update leads set follow_up_at=$2 where id=$1`, [r.id, followUp]);
      return r.id;
    };
    await mk("new", new Date(Date.now() - 86400000).toISOString());
    await mk("interested");
    await mk("converted");
    await mk("lost");
    const rows = await getAgentMetrics(accountId, { q: tag });
    assert.equal(rows.length, 1);
    const a = rows[0]!;
    assert.equal(a.user_id, agentId);
    assert.equal(a.assigned, 4);
    assert.equal(a.active, 2);
    assert.equal(a.converted, 1);
    assert.equal(a.lost, 1);
    assert.equal(a.overdue_follow_ups, 1);
    assert.equal(a.conversion_rate, 25);

    const list = await searchLeads(accountId, { q: tag, agent: agentId, page: 1, pageSize: 50 });
    assert.equal(list.total, a.assigned, "drill-in list matches the count");
    const onlyConverted = await getAgentMetrics(accountId, { q: tag, status: "converted" });
    assert.equal(onlyConverted[0]!.assigned, 1);
  });
});
