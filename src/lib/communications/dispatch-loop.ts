/**
 * In-process due-campaign dispatcher for hosts without Vercel Cron (e.g. Railway).
 * Enabled with ENABLE_COMM_DISPATCH_LOOP=1.
 */

import { dispatchDueCampaigns } from "@/lib/communications/dispatch";
import { reclaimInterruptedMessageSends } from "@/lib/communications/reclaim";
import { ensureSeeded, sql } from "@/lib/db";
import { acquireWorkerLease, releaseWorkerLease } from "@/lib/jobs/worker-lease";
import { reclaimStaleJobs } from "@/lib/jobs/recovery";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";

const DEFAULT_INTERVAL_MS = 60_000;
let started = false;
let timer: ReturnType<typeof setInterval> | null = null;

async function runDispatchTick() {
  await ensureSeeded();
  const lease = await acquireWorkerLease({
    leaseName: "communications_dispatch",
    ttlSeconds: 90,
  });
  if (!lease.ok) return;

  try {
    await reclaimStaleJobs().catch(() => null);
    await reclaimInterruptedMessageSends();
    await dispatchDueCampaigns();
    const whatsappAccounts = await sql<{ account_id: string }>(
      `select distinct account_id
       from marketing_campaigns
       where channel = 'whatsapp'
         and status in ('scheduled', 'sending')
         and (scheduled_at is null or scheduled_at <= now())
       limit 20`,
    );
    for (const row of whatsappAccounts) {
      await processWhatsAppCampaignQueue({ accountId: row.account_id, limit: 20 });
    }
    await releaseWorkerLease({
      leaseName: "communications_dispatch",
      holderId: lease.holderId,
      result: {
        accounts: whatsappAccounts.length,
        at: new Date().toISOString(),
        source: "dispatch_loop",
      },
    });
  } catch (error) {
    await releaseWorkerLease({
      leaseName: "communications_dispatch",
      holderId: lease.holderId,
      result: {
        error: error instanceof Error ? error.message : "dispatch_loop_failed",
        source: "dispatch_loop",
      },
    });
  }
}

export function startCommunicationsDispatchLoop() {
  if (started) return;
  const raw = process.env.ENABLE_COMM_DISPATCH_LOOP?.trim().toLowerCase();
  if (!(raw === "1" || raw === "true" || raw === "yes" || raw === "on")) return;

  started = true;
  const intervalMs = Math.max(
    30_000,
    Number(process.env.COMM_DISPATCH_LOOP_MS || DEFAULT_INTERVAL_MS) || DEFAULT_INTERVAL_MS,
  );
  // Delay first tick so boot/migrations settle.
  setTimeout(() => {
    void runDispatchTick();
    timer = setInterval(() => {
      void runDispatchTick();
    }, intervalMs);
    if (typeof timer.unref === "function") timer.unref();
  }, 15_000);
}
