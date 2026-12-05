import { ensureSeeded, sql } from "@/lib/db";

/**
 * Mark interrupted provider calls as reconcile.
 * Does not release wallet automatically — ambiguous timeouts stay reserved.
 */
export async function reclaimInterruptedMessageSends(staleMinutes = 15) {
  await ensureSeeded();
  const rows = await sql<{ id: string }>(
    `update campaign_messages
     set status = 'reconcile',
         error_detail = coalesce(error_detail, 'reclaimed_stale_calling'),
         updated_at = now()
     where status = 'calling'
       and updated_at < now() - ($1::text || ' minutes')::interval
     returning id`,
    [String(Math.max(1, staleMinutes))],
  );
  return { reclaimed: rows.length };
}
