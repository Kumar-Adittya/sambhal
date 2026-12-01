import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { graphGet } from "@/lib/ads/graph";
import { getDecryptedUserToken } from "@/lib/ads/oauth";
import { writeMetaAudit } from "@/lib/ads/audit";
import { fromMetaBudgetUnits } from "@/lib/ads/budget";
import { getMetaConnection } from "@/lib/ads/meta";

/** Insights fields requested from Meta — omit when unavailable rather than inventing zeros. */
export const INSIGHTS_FIELDS = [
  "spend",
  "impressions",
  "reach",
  "frequency",
  "clicks",
  "inline_link_clicks",
  "ctr",
  "cpc",
  "cpm",
  "actions",
  "cost_per_action_type",
  "campaign_id",
  "campaign_name",
  "adset_id",
  "adset_name",
  "ad_id",
  "ad_name",
  "account_currency",
  "date_start",
  "date_stop",
] as const;

function actPath(adAccountId: string) {
  return adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
}

function parseMetricNumber(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function extractLeads(actions: unknown): { leads: number | null; costPerLead: number | null } {
  if (!Array.isArray(actions)) return { leads: null, costPerLead: null };
  let leads: number | null = null;
  for (const row of actions) {
    const r = row as { action_type?: string; value?: string };
    if (r.action_type === "lead" || r.action_type === "onsite_conversion.lead_grouped") {
      const n = parseMetricNumber(r.value);
      if (n != null) leads = (leads || 0) + n;
    }
  }
  return { leads, costPerLead: null };
}

export function normalizeInsightsRow(raw: Record<string, unknown>) {
  const unavailable: string[] = [];
  const pick = (key: string) => {
    if (!(key in raw) || raw[key] == null || raw[key] === "") {
      unavailable.push(key);
      return null;
    }
    return raw[key];
  };

  const spendRaw = pick("spend");
  const impressions = parseMetricNumber(pick("impressions"));
  const reach = parseMetricNumber(pick("reach"));
  const frequency = parseMetricNumber(pick("frequency"));
  const clicks = parseMetricNumber(pick("clicks"));
  const linkClicks = parseMetricNumber(pick("inline_link_clicks"));
  const ctr = parseMetricNumber(pick("ctr"));
  const cpc = parseMetricNumber(pick("cpc"));
  const cpm = parseMetricNumber(pick("cpm"));
  const spend = spendRaw != null ? parseMetricNumber(spendRaw) : null;
  const { leads } = extractLeads(raw.actions);

  // cost_per_action_type for lead
  let costPerLead: number | null = null;
  if (Array.isArray(raw.cost_per_action_type)) {
    for (const row of raw.cost_per_action_type as { action_type?: string; value?: string }[]) {
      if (row.action_type === "lead") {
        costPerLead = parseMetricNumber(row.value);
      }
    }
  }
  if (leads == null) unavailable.push("leads");
  if (costPerLead == null) unavailable.push("cost_per_lead");

  return {
    metrics: {
      spend,
      impressions,
      reach,
      frequency,
      clicks,
      link_clicks: linkClicks,
      ctr,
      cpc,
      cpm,
      leads,
      cost_per_lead: costPerLead,
      currency: raw.account_currency ? String(raw.account_currency) : null,
      date_start: raw.date_start ? String(raw.date_start) : null,
      date_stop: raw.date_stop ? String(raw.date_stop) : null,
    },
    unavailable_metrics: unavailable,
  };
}

export async function enqueueInsightsSync(input: {
  accountId: string;
  trigger?: "manual" | "scheduled" | "publish";
  datePreset?: string;
  timeRange?: { since: string; until: string } | null;
}) {
  await ensureSeeded();
  const conn = await getMetaConnection(input.accountId);
  if (!conn || conn.mode !== "live" || !conn.has_credentials) {
    return {
      ok: false as const,
      error: "live_connection_required",
      message: "Insights sync requires a live Meta connection. Demo metrics are never mixed in.",
    };
  }

  const row = await sqlOne<{ id: string }>(
    `insert into meta_insights_sync_jobs (
       account_id, status, trigger, date_preset, time_range
     ) values ($1::uuid,'queued',$2,$3,$4::jsonb)
     returning id`,
    [
      input.accountId,
      input.trigger || "manual",
      input.datePreset || "last_7d",
      input.timeRange ? JSON.stringify(input.timeRange) : null,
    ],
  );
  return { ok: true as const, jobId: row!.id };
}

export async function processInsightsSyncJobs(limit = 5) {
  await ensureSeeded();
  const jobs = await sql<{
    id: string;
    account_id: string;
    date_preset: string | null;
    time_range: { since?: string; until?: string } | null;
    attempts: number;
    max_attempts: number;
  }>(
    `update meta_insights_sync_jobs
     set status='processing', attempts=attempts+1, started_at=now(), updated_at=now()
     where id in (
       select id from meta_insights_sync_jobs
       where status='queued' and available_at <= now()
       order by created_at asc
       limit $1
       for update skip locked
     )
     returning id, account_id, date_preset, time_range, attempts, max_attempts`,
    [limit],
  );

  const results = [];
  for (const job of jobs) {
    try {
      const synced = await syncAccountInsights(job.account_id, {
        datePreset: job.date_preset || "last_7d",
        timeRange: job.time_range || null,
      });
      if (!synced.ok) throw new Error(synced.error);
      await sql(
        `update meta_insights_sync_jobs set
           status='completed', finished_at=now(), result_meta=$2::jsonb, updated_at=now()
         where id=$1::uuid`,
        [job.id, JSON.stringify(synced)],
      );
      results.push({ jobId: job.id, ok: true });
    } catch (err) {
      const message = String(err);
      const retry = job.attempts < job.max_attempts;
      const backoffMin = Math.min(60, 2 ** job.attempts);
      const availableAt = new Date(Date.now() + backoffMin * 60_000).toISOString();
      await sql(
        `update meta_insights_sync_jobs set
           status=$2,
           error_message=$3,
           available_at=case when $4 then $5::timestamptz else available_at end,
           finished_at=case when $4 then null else now() end,
           updated_at=now()
         where id=$1::uuid`,
        [job.id, retry ? "queued" : "failed", message, retry, availableAt],
      );
      results.push({ jobId: job.id, ok: false, error: message });
    }
  }
  return results;
}

export async function syncAccountInsights(
  accountId: string,
  opts: {
    datePreset?: string;
    timeRange?: { since?: string; until?: string } | null;
  } = {},
) {
  await ensureSeeded();
  const conn = await getMetaConnection(accountId);
  if (!conn?.meta_ad_account_id) {
    return { ok: false as const, error: "ad_account_missing" };
  }
  if (conn.mode !== "live") {
    return { ok: false as const, error: "demo_insights_forbidden" };
  }

  const auth = await getDecryptedUserToken(accountId);
  if (!auth?.token) return { ok: false as const, error: "token_missing_or_expired" };

  const params: Record<string, string> = {
    fields: INSIGHTS_FIELDS.join(","),
    level: "campaign",
    limit: "50",
  };
  if (opts.timeRange?.since && opts.timeRange?.until) {
    params.time_range = JSON.stringify({
      since: opts.timeRange.since,
      until: opts.timeRange.until,
    });
  } else {
    params.date_preset = opts.datePreset || "last_7d";
  }

  let nextPath: string | null = `/${actPath(conn.meta_ad_account_id)}/insights`;
  let nextParams: Record<string, string> | null = params;
  let pages = 0;
  let stored = 0;

  type InsightsPage = {
    data?: Record<string, unknown>[];
    paging?: { next?: string };
  };
  while (nextPath && pages < 10) {
    pages += 1;
    const res: Awaited<ReturnType<typeof graphGet<InsightsPage>>> = await graphGet<InsightsPage>(
      nextPath,
      auth.token,
      nextParams || {},
    );
    if (!res.ok) {
      return { ok: false as const, error: res.error.message, pages, stored };
    }

    for (const row of res.data.data || []) {
      const normalized = normalizeInsightsRow(row);
      const objectId = String(row.campaign_id || row.date_start || "unknown");
      const dateStart = String(row.date_start || opts.timeRange?.since || "1970-01-01");
      const dateStop = String(row.date_stop || opts.timeRange?.until || dateStart);

      const sambhalCampaign = row.campaign_id
        ? await sqlOne<{ id: string }>(
            `select id from meta_ad_campaigns
             where account_id=$1 and external_campaign_id=$2`,
            [accountId, String(row.campaign_id)],
          )
        : null;

      await sql(
        `insert into meta_ad_insights_snapshots (
           account_id, object_type, object_id, sambhal_campaign_id,
           date_start, date_stop, currency, metrics, unavailable_metrics, raw, synced_at
         ) values (
           $1::uuid,'campaign',$2,nullif($3,'')::uuid,$4::date,$5::date,$6,$7::jsonb,$8::jsonb,$9::jsonb,now()
         )
         on conflict (account_id, object_type, object_id, date_start, date_stop) do update set
           metrics=excluded.metrics,
           unavailable_metrics=excluded.unavailable_metrics,
           raw=excluded.raw,
           currency=excluded.currency,
           sambhal_campaign_id=coalesce(excluded.sambhal_campaign_id, meta_ad_insights_snapshots.sambhal_campaign_id),
           synced_at=now()`,
        [
          accountId,
          objectId,
          sambhalCampaign?.id || "",
          dateStart,
          dateStop,
          normalized.metrics.currency,
          JSON.stringify(normalized.metrics),
          JSON.stringify(normalized.unavailable_metrics),
          JSON.stringify(row),
        ],
      );

      if (sambhalCampaign && normalized.metrics.spend != null) {
        await sql(
          `update meta_ad_campaigns set
             spend_to_date=$3,
             performance=coalesce(performance,'{}'::jsonb) || $4::jsonb,
             last_synced_at=now(),
             updated_at=now()
           where account_id=$1 and id=$2::uuid and demo=false`,
          [
            accountId,
            sambhalCampaign.id,
            normalized.metrics.spend,
            JSON.stringify({
              insights: normalized.metrics,
              unavailable: normalized.unavailable_metrics,
              synced_at: new Date().toISOString(),
            }),
          ],
        );
      }
      stored += 1;
    }

    if (res.data.paging?.next) {
      nextPath = res.data.paging.next;
      nextParams = null; // absolute next URL already contains query params
    } else {
      nextPath = null;
    }
  }

  await writeMetaAudit({
    accountId,
    action: "insights_synced",
    detail: { pages, stored, date_preset: opts.datePreset || null },
  });

  return { ok: true as const, pages, stored };
}

export async function listInsights(
  accountId: string,
  opts: { objectType?: string; campaignId?: string } = {},
) {
  await ensureSeeded();
  if (opts.campaignId) {
    return sql(
      `select id, object_type, object_id, date_start, date_stop, currency, metrics,
              unavailable_metrics, synced_at
       from meta_ad_insights_snapshots
       where account_id=$1 and sambhal_campaign_id=$2::uuid
       order by synced_at desc limit 100`,
      [accountId, opts.campaignId],
    );
  }
  return sql(
    `select id, object_type, object_id, date_start, date_stop, currency, metrics,
            unavailable_metrics, synced_at
     from meta_ad_insights_snapshots
     where account_id=$1
       and ($2='' or object_type=$2)
     order by synced_at desc limit 100`,
    [accountId, opts.objectType || ""],
  );
}

export async function insightsStale(accountId: string, maxAgeMinutes = 360) {
  const latest = await sqlOne<{ synced_at: string }>(
    `select synced_at from meta_ad_insights_snapshots
     where account_id=$1 order by synced_at desc limit 1`,
    [accountId],
  );
  if (!latest) return { stale: true, reason: "never_synced" as const, synced_at: null };
  const age = Date.now() - new Date(latest.synced_at).getTime();
  const stale = age > maxAgeMinutes * 60_000;
  return { stale, reason: stale ? ("max_age" as const) : ("fresh" as const), synced_at: latest.synced_at };
}

export { fromMetaBudgetUnits };
