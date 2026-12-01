import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { reclaimStaleJobs } from "@/lib/jobs/recovery";
import {
  enqueuePublishJob,
  processQueuedPublishJobs,
} from "@/lib/integrations/portals/jobs";
import { processAutomationJobs } from "@/lib/automations/engine";

describe("background job recovery", () => {
  let accountId = "";
  let listingId = "";

  before(async () => {
    await ensureSeeded();
    const acct = await sqlOne<{ id: string }>(
      `select id from accounts where slug='aura-estates'`,
    );
    assert.ok(acct);
    accountId = acct!.id;
    const listing = await sqlOne<{ id: string }>(
      `select id from listings where account_id=$1 limit 1`,
      [accountId],
    );
    assert.ok(listing);
    listingId = listing!.id;
  });

  it("claims publish jobs atomically and prevents double processing", async () => {
    await sql(
      `delete from portal_publish_jobs where account_id=$1 and listing_id=$2`,
      [accountId, listingId],
    );
    await enqueuePublishJob({
      accountId,
      listingId,
      portalListingId: null,
      portalCode: "99acres",
      action: "publish",
      demo: true,
    });

    const [a, b] = await Promise.all([
      processQueuedPublishJobs({ accountId, limit: 5, skipReclaim: true }),
      processQueuedPublishJobs({ accountId, limit: 5, skipReclaim: true }),
    ]);
    const processedIds = [...a, ...b]
      .map((r: { jobId?: string }) => r.jobId)
      .filter(Boolean) as string[];
    // Same job must not complete twice as two successful distinct processings
    const unique = new Set(processedIds);
    assert.equal(unique.size, processedIds.length);

    const stuck = await sqlOne<{ n: number }>(
      `select count(*)::int as n from portal_publish_jobs
       where account_id=$1 and listing_id=$2 and status='processing'`,
      [accountId, listingId],
    );
    assert.equal(stuck?.n ?? 0, 0);
  });

  it("reclaims stale processing jobs for retry", async () => {
    await sql(
      `delete from portal_publish_jobs where account_id=$1 and listing_id=$2`,
      [accountId, listingId],
    );
    const job = await sqlOne<{ id: string }>(
      `insert into portal_publish_jobs
         (account_id, listing_id, portal_code, action, status, attempts, max_attempts,
          started_at, available_at, demo)
       values ($1,$2,'housing','publish','processing',1,3,
               now() - interval '60 minutes', now(), true)
       returning id`,
      [accountId, listingId],
    );
    assert.ok(job);

    const summary = await reclaimStaleJobs({
      queues: ["portal_publish_jobs"],
      staleMinutes: 15,
      accountId,
    });
    assert.ok((summary.portal_publish_jobs || 0) >= 1);

    const row = await sqlOne<{ status: string }>(
      `select status from portal_publish_jobs where id=$1`,
      [job!.id],
    );
    assert.equal(row?.status, "queued");
  });

  it("marks exhausted stale jobs as failed", async () => {
    const job = await sqlOne<{ id: string }>(
      `insert into portal_publish_jobs
         (account_id, listing_id, portal_code, action, status, attempts, max_attempts,
          started_at, available_at, demo, last_error)
       values ($1,$2,'magicbricks','publish','processing',3,3,
               now() - interval '60 minutes', now(), true, 'stuck')
       returning id`,
      [accountId, listingId],
    );
    await reclaimStaleJobs({
      queues: ["portal_publish_jobs"],
      staleMinutes: 15,
      accountId,
    });
    const row = await sqlOne<{ status: string }>(
      `select status from portal_publish_jobs where id=$1`,
      [job!.id],
    );
    assert.equal(row?.status, "failed");
  });

  it("automation worker uses skip locked reclaim path without throwing", async () => {
    const results = await processAutomationJobs({
      accountId,
      limit: 2,
      skipReclaim: false,
    });
    assert.ok(results && typeof results.processed === "number");
  });
});

