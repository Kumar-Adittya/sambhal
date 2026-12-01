import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { recordConsent } from "@/lib/privacy/consent";
import { eraseSubjectData, exportSubjectData } from "@/lib/privacy/dsar";

describe("DPDP DSAR helpers", () => {
  let accountId = "";
  const mobile = "9111222333";

  before(async () => {
    await ensureSeeded();
    const a = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    assert.ok(a);
    accountId = a!.id;
  });

  it("exports and redacts subject data within one tenant", async () => {
    await recordConsent({
      accountId,
      mobile,
      purpose: "property_enquiry",
      channel: "website",
      granted: true,
      source: "dsar-test",
    });

    const exported = await exportSubjectData(accountId, mobile);
    assert.ok(exported.consent_records.length >= 1);
    assert.equal(exported.account_id, accountId);

    const erased = await eraseSubjectData({
      accountId,
      mobile,
      confirm: true,
    });
    assert.equal(erased.ok, true);

    const prefs = await sqlOne<{ whatsapp_opt_in: boolean }>(
      `select whatsapp_opt_in from communication_preferences
       where account_id=$1 and regexp_replace(mobile, '\\D', '', 'g') = $2`,
      [accountId, mobile],
    );
    if (prefs) assert.equal(prefs.whatsapp_opt_in, false);

    const audit = await sqlOne<{ n: number }>(
      `select count(*)::int as n from privacy_audit_logs
       where account_id=$1 and action in ('dsar_export','dsar_erasure')`,
      [accountId],
    );
    assert.ok((audit?.n || 0) >= 2);

    // cleanup noise
    await sql(`delete from privacy_audit_logs where account_id=$1 and action like 'dsar_%'`, [
      accountId,
    ]);
  });

  it("requires confirm for erasure", async () => {
    const denied = await eraseSubjectData({
      accountId,
      mobile: "9000000000",
      confirm: false,
    });
    assert.equal(denied.ok, false);
  });
});
