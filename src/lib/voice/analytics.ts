import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";

export async function getVoiceAnalytics(
  accountId: string,
  options?: { campaignId?: string | null; from?: string | null; to?: string | null },
) {
  await ensureSeeded();
  const gate = await canUseFeature(accountId, "call_analytics");
  if (!gate.allowed) {
    return { allowed: false as const, reason: gate.reason || "call_analytics required" };
  }

  const params: unknown[] = [accountId];
  const clauses = ["c.account_id = $1"];
  if (options?.campaignId) {
    params.push(options.campaignId);
    clauses.push(`c.campaign_id = $${params.length}`);
  }
  if (options?.from) {
    params.push(options.from);
    clauses.push(`c.created_at >= $${params.length}::timestamptz`);
  }
  if (options?.to) {
    params.push(options.to);
    clauses.push(`c.created_at <= $${params.length}::timestamptz`);
  }
  const where = clauses.join(" and ");

  const summary = await sqlOne<{
    total: number;
    initiated: number;
    answered: number;
    completed: number;
    busy: number;
    no_answer: number;
    failed: number;
    avg_duration: number;
    total_connected: number;
    total_cost: number;
  }>(
    `select
       count(*)::int as total,
       count(*) filter (where status not in ('PENDING','CANCELLED'))::int as initiated,
       count(*) filter (where status in ('ANSWERED','COMPLETED'))::int as answered,
       count(*) filter (where status = 'COMPLETED')::int as completed,
       count(*) filter (where status = 'BUSY')::int as busy,
       count(*) filter (where status = 'NO_ANSWER')::int as no_answer,
       count(*) filter (where status = 'FAILED')::int as failed,
       coalesce(avg(duration_seconds) filter (where duration_seconds > 0), 0)::float as avg_duration,
       coalesce(sum(connected_seconds), 0)::int as total_connected,
       coalesce(sum(cost_paise), 0)::bigint as total_cost
     from voice_calls c
     where ${where}`,
    params,
  );

  const byDay = await sql<{ day: string; calls: number; answered: number }>(
    `select to_char(date_trunc('day', c.created_at), 'YYYY-MM-DD') as day,
            count(*)::int as calls,
            count(*) filter (where status in ('ANSWERED','COMPLETED'))::int as answered
     from voice_calls c
     where ${where}
     group by 1
     order by 1 asc
     limit 60`,
    params,
  );

  const byAgent = await sql<{
    agent_user_id: string | null;
    calls: number;
    answered: number;
    dispositions: number;
  }>(
    `select c.agent_user_id,
            count(*)::int as calls,
            count(*) filter (where c.status in ('ANSWERED','COMPLETED'))::int as answered,
            count(d.id)::int as dispositions
     from voice_calls c
     left join voice_call_dispositions d on d.call_id = c.id
     where ${where}
     group by c.agent_user_id
     order by calls desc
     limit 50`,
    params,
  );

  const outcomes = await sql<{ disposition: string; count: number }>(
    `select d.disposition, count(*)::int as count
     from voice_call_dispositions d
     join voice_calls c on c.id = d.call_id
     where ${where}
     group by d.disposition
     order by count desc`,
    params,
  );

  const audience = options?.campaignId
    ? await sqlOne<{
        eligible: number;
        queued: number;
        excluded: number;
      }>(
        `select
           count(*) filter (where status not in ('EXCLUDED'))::int as eligible,
           count(*) filter (where status in ('PENDING','QUEUED','CLAIMED'))::int as queued,
           count(*) filter (where status = 'EXCLUDED')::int as excluded
         from voice_campaign_recipients where campaign_id = $1`,
        [options.campaignId],
      )
    : null;

  return {
    allowed: true as const,
    summary: summary || {
      total: 0,
      initiated: 0,
      answered: 0,
      completed: 0,
      busy: 0,
      no_answer: 0,
      failed: 0,
      avg_duration: 0,
      total_connected: 0,
      total_cost: 0,
    },
    byDay,
    byAgent,
    outcomes,
    audience,
  };
}

export function voiceAnalyticsToCsv(
  rows: Array<Record<string, unknown>>,
): string {
  if (!rows.length) return "empty\n";
  const keys = Object.keys(rows[0]);
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return `${keys.join(",")}\n${rows.map((r) => keys.map((k) => escape(r[k])).join(",")).join("\n")}\n`;
}
