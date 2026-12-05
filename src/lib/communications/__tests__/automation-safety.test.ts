import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  enqueueAutomationJob,
  fireAutomationTrigger,
  processAutomationJobs,
  retryAutomationJob,
} from "@/lib/automations/engine";
import {
  planCommunicationJourney,
  summarizeJourneySteps,
} from "@/lib/communications/journey";
import {
  assertChannelSendAllowed,
  assertLeadOwnedByAccount,
  automationEventDedupeKey,
} from "@/lib/communications/send-guards";
import { isAddressSuppressed } from "@/lib/communications/suppression";
import { getWallet } from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { isDemoBootstrapAllowed } from "@/lib/security/demo-bootstrap";
import { seedDemoData } from "@/lib/seed";

describe("Phase 12 automation safety", () => {
  let accountId: string;
  let otherAccountId: string;
  let leadId: string;
  let otherLeadId: string;

  before(async () => {
    await ensureSeeded();
    const a = await sqlOne<{ id: string }>(
      `select id from accounts where slug='aura-estates'`,
    );
    const b = await sqlOne<{ id: string }>(
      `select id from accounts where slug='nestfind'`,
    );
    assert.ok(a?.id && b?.id);
    accountId = a!.id;
    otherAccountId = b!.id;

    const lead = await sqlOne<{ id: string }>(
      `select id from leads where account_id=$1 limit 1`,
      [accountId],
    );
    const otherLead = await sqlOne<{ id: string }>(
      `select id from leads where account_id=$1 limit 1`,
      [otherAccountId],
    );
    assert.ok(lead?.id && otherLead?.id);
    leadId = lead!.id;
    otherLeadId = otherLead!.id;
  });

  it("rejects cross-tenant lead ownership checks", async () => {
    const ok = await assertLeadOwnedByAccount(accountId, leadId);
    assert.equal(ok.ok, true);
    const cross = await assertLeadOwnedByAccount(accountId, otherLeadId);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.error, "lead_not_found");
  });

  it("refuses to enqueue automation jobs for another tenant's lead", async () => {
    const result = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId: otherLeadId,
      dedupeKey: `phase12_cross_${Date.now()}`,
      demo: true,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, "lead_not_found");

    const fire = await fireAutomationTrigger({
      accountId,
      triggerKey: "lead_created",
      leadId: otherLeadId,
      demo: true,
    });
    assert.equal(fire.error, "lead_not_found");
    assert.equal(fire.matched, 0);
  });

  it("dedupes duplicate and concurrent lead_created events", async () => {
    const stamp = Date.now();
    const dedupe = automationEventDedupeKey({
      triggerKey: "lead_created",
      ruleId: `rule_phase12_${stamp}`,
      leadId,
    });

    const [a, b, c] = await Promise.all([
      enqueueAutomationJob({
        accountId,
        triggerKey: "lead_created",
        leadId,
        dedupeKey: dedupe,
        demo: true,
      }),
      enqueueAutomationJob({
        accountId,
        triggerKey: "lead_created",
        leadId,
        dedupeKey: dedupe,
        demo: true,
      }),
      enqueueAutomationJob({
        accountId,
        triggerKey: "lead_created",
        leadId,
        dedupeKey: dedupe,
        demo: true,
      }),
    ]);

    const queued = [a, b, c].filter((r) => r.ok && r.queued).length;
    const duplicates = [a, b, c].filter((r) => r.ok && "duplicate" in r && r.duplicate).length;
    assert.equal(queued, 1);
    assert.equal(duplicates, 2);

    const count = await sqlOne<{ c: number }>(
      `select count(*)::int as c from automation_jobs
       where account_id=$1 and dedupe_key=$2`,
      [accountId, dedupe],
    );
    assert.equal(count?.c, 1);

    // After skip/complete, re-fire with same key must not insert another row.
    await sql(
      `update automation_jobs set status='skipped', last_error='test_skip', finished_at=now()
       where account_id=$1 and dedupe_key=$2`,
      [accountId, dedupe],
    );
    const again = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId,
      dedupeKey: dedupe,
      demo: true,
    });
    assert.equal(again.ok && again.queued, false);
    assert.equal(again.ok && "duplicate" in again && again.duplicate, true);
  });

  it("blocks send when address is suppressed", async () => {
    const phone = "919888877766";
    await sql(
      `insert into suppression_list (account_id, channel, address, reason)
       values ($1,'whatsapp',$2,'phase12_test')
       on conflict do nothing`,
      [accountId, phone],
    );
    assert.equal(await isAddressSuppressed(accountId, "whatsapp", phone), true);

    const gate = await assertChannelSendAllowed({
      accountId,
      channel: "whatsapp",
      phone,
      leadStatus: "new",
      whatsappConsent: true,
      legacyConsent: true,
    });
    assert.equal(gate.allowed, false);
    if (!gate.allowed) assert.equal(gate.reason, "suppressed");
  });

  it("blocks SMS/email without channel consent", async () => {
    const sms = await assertChannelSendAllowed({
      accountId,
      channel: "sms",
      phone: "919111122233",
      leadStatus: "new",
    });
    assert.equal(sms.allowed, false);
    if (!sms.allowed) assert.equal(sms.reason, "sms_consent_missing");

    const email = await assertChannelSendAllowed({
      accountId,
      channel: "email",
      email: "nobody@example.com",
      leadStatus: "new",
    });
    assert.equal(email.allowed, false);
    if (!email.allowed) assert.equal(email.reason, "email_consent_missing");
  });

  it("journey preview planning does not touch wallet or enqueue jobs", async () => {
    const walletBefore = await getWallet(accountId);
    const txBefore = await sqlOne<{ c: number }>(
      `select count(*)::int as c from wallet_transactions where account_id=$1`,
      [accountId],
    );
    const jobsBefore = await sqlOne<{ c: number }>(
      `select count(*)::int as c from automation_jobs where account_id=$1`,
      [accountId],
    );
    const msgsBefore = await sqlOne<{ c: number }>(
      `select count(*)::int as c from campaign_messages where account_id=$1`,
      [accountId],
    );

    const steps = planCommunicationJourney({
      trigger: "lead_created",
      status: "new",
      whatsappConsent: true,
      smsConsent: false,
      emailConsent: false,
      sourceEligible: true,
    });
    const summary = summarizeJourneySteps(steps);
    assert.ok(summary.length > 0);
    assert.equal(steps.some((s) => s.action === "send_whatsapp_template"), true);

    const walletAfter = await getWallet(accountId);
    const txAfter = await sqlOne<{ c: number }>(
      `select count(*)::int as c from wallet_transactions where account_id=$1`,
      [accountId],
    );
    const jobsAfter = await sqlOne<{ c: number }>(
      `select count(*)::int as c from automation_jobs where account_id=$1`,
      [accountId],
    );
    const msgsAfter = await sqlOne<{ c: number }>(
      `select count(*)::int as c from campaign_messages where account_id=$1`,
      [accountId],
    );

    assert.equal(walletAfter.balancePaise, walletBefore.balancePaise);
    assert.equal(txAfter?.c, txBefore?.c);
    assert.equal(jobsAfter?.c, jobsBefore?.c);
    assert.equal(msgsAfter?.c, msgsBefore?.c);
  });

  it("does not retry consent-skipped jobs and caps exhausted attempts", async () => {
    const dedupe = `phase12_retry_${Date.now()}`;
    const enq = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId,
      dedupeKey: dedupe,
      demo: true,
    });
    assert.equal(enq.ok && enq.queued, true);
    const jobId = enq.ok && "jobId" in enq ? enq.jobId : null;
    assert.ok(jobId);

    await sql(
      `update automation_jobs set status='skipped', last_error='whatsapp_consent_missing',
         finished_at=now(), attempts=0, max_attempts=3
       where id=$1 and account_id=$2`,
      [jobId, accountId],
    );
    const skipRetry = await retryAutomationJob(accountId, jobId!);
    assert.equal(skipRetry.ok, false);
    if (!skipRetry.ok) assert.equal(skipRetry.error, "not_retryable_skipped");

    await sql(
      `update automation_jobs set status='failed', last_error='send_failed',
         attempts=3, max_attempts=3, finished_at=now()
       where id=$1 and account_id=$2`,
      [jobId, accountId],
    );
    const exhausted = await retryAutomationJob(accountId, jobId!);
    assert.equal(exhausted.ok, false);
    if (!exhausted.ok) assert.equal(exhausted.error, "max_attempts_exhausted");

    // Legitimate retry preserves history on the same row.
    await sql(
      `update automation_jobs set status='failed', last_error='transient',
         attempts=1, max_attempts=3, finished_at=now(),
         result_meta='{}'::jsonb
       where id=$1 and account_id=$2`,
      [jobId, accountId],
    );
    const okRetry = await retryAutomationJob(accountId, jobId!);
    assert.equal(okRetry.ok, true);
    const row = await sqlOne<{
      status: string;
      attempts: number;
      result_meta: Record<string, unknown> | string;
    }>(`select status, attempts, result_meta from automation_jobs where id=$1 and account_id=$2`, [
      jobId,
      accountId,
    ]);
    assert.equal(row?.status, "queued");
    assert.equal(row?.attempts, 1);
    const meta =
      typeof row?.result_meta === "string"
        ? JSON.parse(row.result_meta)
        : row?.result_meta;
    assert.ok(Array.isArray(meta?.retry_history));
    assert.equal((meta?.retry_history as unknown[]).length, 1);
  });

  it("blocks demo seed on production-like hosts and allows local", async () => {
    const previousAllow = process.env.ALLOW_DEMO_SEED;
    const previousMode = process.env.COMMUNICATIONS_PROVIDER_MODE;
    try {
      delete process.env.ALLOW_DEMO_SEED;
      delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      // Local/test default
      assert.equal(isDemoBootstrapAllowed(), true);

      process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
      assert.equal(isDemoBootstrapAllowed(), false);
      await assert.rejects(() => seedDemoData(), /demo_seed_blocked/);

      process.env.ALLOW_DEMO_SEED = "1";
      assert.equal(isDemoBootstrapAllowed(), true);
    } finally {
      if (previousAllow == null) delete process.env.ALLOW_DEMO_SEED;
      else process.env.ALLOW_DEMO_SEED = previousAllow;
      if (previousMode == null) delete process.env.COMMUNICATIONS_PROVIDER_MODE;
      else process.env.COMMUNICATIONS_PROVIDER_MODE = previousMode;
    }
  });

  it("canonicalizes trigger aliases onto one event dedupe key", async () => {
    const fresh = await sqlOne<{ id: string }>(
      `insert into leads (account_id, name, mobile, status, consent, source)
       values ($1,'Alias Probe',$2,'new',true,'website')
       returning id`,
      [accountId, `9198${String(Date.now()).slice(-8)}`],
    );
    assert.ok(fresh?.id);
    const first = await enqueueAutomationJob({
      accountId,
      triggerKey: "lead_created",
      leadId: fresh!.id,
      demo: true,
    });
    const second = await enqueueAutomationJob({
      accountId,
      triggerKey: "new_property_lead",
      leadId: fresh!.id,
      demo: true,
    });
    assert.equal(first.ok && first.queued, true);
    assert.equal(second.ok && "duplicate" in second && second.duplicate, true);
    const count = await sqlOne<{ c: number }>(
      `select count(*)::int as c from automation_jobs
       where account_id=$1 and lead_id=$2
         and dedupe_key=$3`,
      [
        accountId,
        fresh!.id,
        automationEventDedupeKey({ triggerKey: "lead_created", leadId: fresh!.id }),
      ],
    );
    assert.equal(count?.c, 1);
  });

  it("processAutomationJobs stays tenant-scoped for a foreign lead id on a job", async () => {
    // Insert a job that somehow references another tenant's lead id (defense in depth).
    const rogue = await sqlOne<{ id: string }>(
      `insert into automation_jobs
        (account_id, trigger_key, lead_id, dedupe_key, status, demo, payload, available_at)
       values ($1,'lead_created',$2,$3,'queued',true,'{}'::jsonb,now())
       returning id`,
      [accountId, otherLeadId, `phase12_rogue_${Date.now()}`],
    );
    assert.ok(rogue?.id);
    await processAutomationJobs({ accountId, limit: 20, skipReclaim: true });
    const after = await sqlOne<{ status: string; last_error: string | null }>(
      `select status, last_error from automation_jobs where id=$1 and account_id=$2`,
      [rogue!.id, accountId],
    );
    assert.equal(after?.status, "failed");
    assert.equal(after?.last_error, "lead_not_found");
  });
});
