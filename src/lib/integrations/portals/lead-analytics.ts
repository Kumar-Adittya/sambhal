import { ensureSeeded, sql } from "@/lib/db";
import { PORTAL_CODES } from "./types";

export async function getPortalLeadAnalytics(accountId: string) {
  await ensureSeeded();

  const bySourceQ = sql<{
    source: string;
    count: number;
    converted: number;
    new_count: number;
    contacted: number;
    duplicates: number;
  }>(
    `select coalesce(source,'unknown') as source,
            count(*)::int as count,
            count(*) filter (where status='converted')::int as converted,
            count(*) filter (where status='new')::int as new_count,
            count(*) filter (where status='contacted')::int as contacted,
            count(*) filter (where duplicate_of is not null)::int as duplicates
     from leads
     where account_id=$1
     group by coalesce(source,'unknown')
     order by count desc`,
    [accountId],
  );

  const byPropertyQ = sql<{
    listing_id: string | null;
    property_code: string | null;
    title: string | null;
    count: number;
  }>(
    `select l.listing_id, li.property_code, li.title, count(*)::int as count
     from leads l
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where l.account_id=$1 and l.source = any($2::text[])
     group by l.listing_id, li.property_code, li.title
     order by count desc
     limit 12`,
    [accountId, [...PORTAL_CODES]],
  );

  const byAgentQ = sql<{
    user_id: string | null;
    name: string | null;
    count: number;
    converted: number;
  }>(
    `select l.assigned_to_user_id as user_id, u.name,
            count(*)::int as count,
            count(*) filter (where l.status='converted')::int as converted
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     where l.account_id=$1
     group by l.assigned_to_user_id, u.name
     order by count desc`,
    [accountId],
  );

  // Independent queries: run them together rather than one after another.
  const [bySource, byProperty, byAgent] = await Promise.all([bySourceQ, byPropertyQ, byAgentQ]);

  const portalOnly = bySource.filter((r) =>
    (PORTAL_CODES as readonly string[]).includes(r.source),
  );
  const portalTotal = portalOnly.reduce((s, r) => s + r.count, 0);
  const portalConverted = portalOnly.reduce((s, r) => s + r.converted, 0);

  return {
    by_source: bySource.map((r) => ({
      ...r,
      conversion_rate: r.count ? Math.round((r.converted / r.count) * 1000) / 10 : 0,
    })),
    by_property: byProperty,
    by_agent: byAgent.map((r) => ({
      ...r,
      conversion_rate: r.count ? Math.round((r.converted / r.count) * 1000) / 10 : 0,
    })),
    portal_summary: {
      total: portalTotal,
      converted: portalConverted,
      conversion_rate: portalTotal
        ? Math.round((portalConverted / portalTotal) * 1000) / 10
        : 0,
      new_count: portalOnly.reduce((s, r) => s + r.new_count, 0),
      contacted: portalOnly.reduce((s, r) => s + r.contacted, 0),
      duplicates: portalOnly.reduce((s, r) => s + r.duplicates, 0),
    },
  };
}
