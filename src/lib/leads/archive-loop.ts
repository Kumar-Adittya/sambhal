/**
 * Background sweep that archives leads left in Lost / Not Interested for 90 days.
 *
 * Same pattern as the communications dispatch loop (in-process timer + Postgres
 * worker lease so only one instance runs a sweep at a time). Runs hourly; the
 * Leads page also sweeps its own account on load, so a sleeping instance can
 * never show a stale lead. Turn off with DISABLE_LEAD_ARCHIVE_LOOP=1.
 */

import { acquireWorkerLease, releaseWorkerLease } from "@/lib/jobs/worker-lease";
import { archiveStaleLostLeads } from "./manage";

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000;
const LEASE = "lead_archive_sweep";
let started = false;

export async function runLeadArchiveSweep(source: string) {
  const lease = await acquireWorkerLease({ leaseName: LEASE, ttlSeconds: 300 });
  if (!lease.ok) return { skipped: true as const };
  try {
    const result = await archiveStaleLostLeads();
    await releaseWorkerLease({
      leaseName: LEASE,
      holderId: lease.holderId,
      result: { ...result, at: new Date().toISOString(), source },
    });
    return { skipped: false as const, ...result };
  } catch (error) {
    await releaseWorkerLease({
      leaseName: LEASE,
      holderId: lease.holderId,
      result: { error: error instanceof Error ? error.message : "sweep_failed", source },
    });
    throw error;
  }
}

export function startLeadArchiveLoop() {
  if (started) return;
  const off = process.env.DISABLE_LEAD_ARCHIVE_LOOP?.trim().toLowerCase();
  if (off === "1" || off === "true" || off === "yes") return;
  started = true;
  const intervalMs = Math.max(
    5 * 60 * 1000,
    Number(process.env.LEAD_ARCHIVE_LOOP_MS || DEFAULT_INTERVAL_MS) || DEFAULT_INTERVAL_MS,
  );
  const tick = () => {
    runLeadArchiveSweep("archive_loop").catch((error) => {
      console.error("[leads] archive sweep failed", error instanceof Error ? error.message : error);
    });
  };
  setTimeout(() => {
    tick();
    const timer = setInterval(tick, intervalMs);
    if (typeof timer.unref === "function") timer.unref();
  }, 30_000);
}
