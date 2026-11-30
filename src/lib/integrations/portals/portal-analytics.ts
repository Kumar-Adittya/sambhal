import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import type { DateRange } from "@/lib/reports";
import { PORTAL_CODES, type PortalCode, isPortalCode } from "./types";

export type PortalAnalyticsFilters = DateRange & {
  portal?: string | null;
  mode?: "all" | "demo" | "live";
};

function dateClause(column: string, range: DateRange, params: unknown[]) {
  let clause = "";
  if (range.from) {
    params.push(range.from);
    clause += ` and ${column} >= $${params.length}::timestamptz`;
  }
  if (range.to) {
    params.push(range.to);
    clause += ` and ${column} < ($${params.length}::date + interval '1 day')`;
  }
  return clause;
}

const QUALIFIED = `('qualified','site_visit_scheduled','site_visit_completed','negotiation','quotation_sent')`;
const PUBLISHED = `'published'`;
const PENDING = `('queued','processing','awaiting_approval')`;
const FAILED = `('failed','validation_failed','rejected')`;

export type PortalPerformanceRow = {
  portal_code: PortalCode;
  published_listings: number;
  demo_listings: number;
  total_enquiries: number;
  unique_customers: number;
  qualified_leads: number;
  site_visits: number;
  converted_leads: number;
  conversion_rate: number;
  cost_per_lead: number | null;
  spend_inr: number | null;
  rank: number;
};

export type PortalDashboardSummary = {
  properties_distributed: number;
  active_portal_listings: number;
  pending_publications: number;
  failed_publications: number;
  total_enquiries: number;
  qualified_leads: number;
  site_visits: number;
  converted_leads: number;
  conversion_rate: number;
  demo_listings: number;
};

/**
 * Tenant-scoped portal analytics. Never fabricates metrics.
 * Published counts exclude demo_simulated and unconfirmed statuses.
 */
export async function getPortalDashboardAnalytics(
  accountId: string,
  filters: PortalAnalyticsFilters = {},
) {
  await ensureSeeded();
  const portal = filters.portal && filters.portal !== "all" ? filters.portal : null;

  const [
    summaryParts,
    performance,
    leadsByPortal,
    monthlyTrends,
    propertyPerf,
    agentConv,
    visitsByPortal,
    publishTrends,
    spendBySource,
  ] = await Promise.all([
    getSummary(accountId, filters, portal),
    getPortalPerformanceComparison(accountId, filters),
    getLeadsByPortalSeries(accountId, filters),
    getMonthlyEnquiryTrends(accountId, filters),
    getPropertyEnquiryPerformance(accountId, filters),
    getAgentLeadConversion(accountId, filters),
    getPortalSiteVisits(accountId, filters),
    getPublicationTrends(accountId, filters),
    getPortalSpendBySource(accountId, filters),
  ]);

  const funnel = [
    { stage: "Enquiries", count: summaryParts.total_enquiries },
    { stage: "Qualified", count: summaryParts.qualified_leads },
    { stage: "Site visits", count: summaryParts.site_visits },
    { stage: "Converted", count: summaryParts.converted_leads },
  ];

  return {
    summary: summaryParts,
    performance,
    charts: {
      leads_by_portal: leadsByPortal,
      monthly_trends: monthlyTrends,
      property_performance: propertyPerf,
      agent_conversion: agentConv,
      visits_by_portal: visitsByPortal,
      funnel,
      publication_trends: publishTrends,
    },
    spend_by_source: spendBySource,
    filters: {
      from: filters.from ?? null,
      to: filters.to ?? null,
      portal: portal ?? "all",
      mode: filters.mode ?? "all",
    },
  };
}

async function getSummary(
  accountId: string,
  filters: PortalAnalyticsFilters,
  portal: string | null,
): Promise<PortalDashboardSummary> {
  const listingParams: unknown[] = [accountId];
  let listingWhere = "account_id=$1";
  if (portal && isPortalCode(portal)) {
    listingParams.push(portal);
    listingWhere += ` and portal_code=$${listingParams.length}`;
  }
  const listingDate = dateClause("updated_at", filters, listingParams);

  const listingStats = await sqlOne<{
    active_portal_listings: number;
    pending_publications: number;
    failed_publications: number;
    demo_listings: number;
    properties_distributed: number;
  }>(
    `select
       count(*) filter (where status = ${PUBLISHED})::int as active_portal_listings,
       count(*) filter (where status in ${PENDING})::int as pending_publications,
       count(*) filter (where status in ${FAILED})::int as failed_publications,
       count(*) filter (where status = 'demo_simulated')::int as demo_listings,
       count(distinct listing_id) filter (where status <> 'draft')::int as properties_distributed
     from portal_listings
     where ${listingWhere} ${listingDate}`,
    listingParams,
  );

  const leadParams: unknown[] = [accountId, [...PORTAL_CODES]];
  let leadWhere = "account_id=$1 and source = any($2::text[])";
  if (portal && isPortalCode(portal)) {
    leadParams.push(portal);
    leadWhere += ` and source=$${leadParams.length}`;
  }
  const leadDate = dateClause("created_at", filters, leadParams);
  const leadStats = await sqlOne<{
    total_enquiries: number;
    qualified_leads: number;
    converted_leads: number;
  }>(
    `select
       count(*)::int as total_enquiries,
       count(*) filter (where status in ${QUALIFIED})::int as qualified_leads,
       count(*) filter (where status='converted')::int as converted_leads
     from leads
     where ${leadWhere} ${leadDate}`,
    leadParams,
  );

  const visitParams: unknown[] = [accountId, [...PORTAL_CODES]];
  let visitWhere = "v.account_id=$1 and l.source = any($2::text[])";
  if (portal && isPortalCode(portal)) {
    visitParams.push(portal);
    visitWhere += ` and l.source=$${visitParams.length}`;
  }
  const visitDate = dateClause("v.scheduled_at", filters, visitParams);
  const visitRow = await sqlOne<{ c: number }>(
    `select count(*)::int as c
     from visits v
     join leads l on l.id = v.lead_id and l.account_id = v.account_id
     where ${visitWhere} ${visitDate}`,
    visitParams,
  );

  const enquiries = leadStats?.total_enquiries ?? 0;
  const converted = leadStats?.converted_leads ?? 0;

  return {
    properties_distributed: listingStats?.properties_distributed ?? 0,
    active_portal_listings: listingStats?.active_portal_listings ?? 0,
    pending_publications: listingStats?.pending_publications ?? 0,
    failed_publications: listingStats?.failed_publications ?? 0,
    total_enquiries: enquiries,
    qualified_leads: leadStats?.qualified_leads ?? 0,
    site_visits: visitRow?.c ?? 0,
    converted_leads: converted,
    conversion_rate: enquiries ? Math.round((converted / enquiries) * 1000) / 10 : 0,
    demo_listings: listingStats?.demo_listings ?? 0,
  };
}

export async function getPortalPerformanceComparison(
  accountId: string,
  filters: PortalAnalyticsFilters = {},
): Promise<PortalPerformanceRow[]> {
  await ensureSeeded();
  const spend = await getPortalSpendBySource(accountId, filters);

  const rows: PortalPerformanceRow[] = [];
  for (const code of PORTAL_CODES) {
    if (filters.portal && filters.portal !== "all" && filters.portal !== code) continue;

    const listingParams: unknown[] = [accountId, code];
    const listingDate = dateClause("updated_at", filters, listingParams);
    const listings = await sqlOne<{
      published_listings: number;
      demo_listings: number;
    }>(
      `select
         count(*) filter (where status = ${PUBLISHED})::int as published_listings,
         count(*) filter (where status = 'demo_simulated')::int as demo_listings
       from portal_listings
       where account_id=$1 and portal_code=$2 ${listingDate}`,
      listingParams,
    );

    const leadParams: unknown[] = [accountId, code];
    const leadDate = dateClause("created_at", filters, leadParams);
    const leads = await sqlOne<{
      total_enquiries: number;
      unique_customers: number;
      qualified_leads: number;
      converted_leads: number;
    }>(
      `select
         count(*)::int as total_enquiries,
         count(distinct right(regexp_replace(mobile, '\\D', '', 'g'), 10))::int as unique_customers,
         count(*) filter (where status in ${QUALIFIED})::int as qualified_leads,
         count(*) filter (where status='converted')::int as converted_leads
       from leads
       where account_id=$1 and source=$2 ${leadDate}`,
      leadParams,
    );

    const visitParams: unknown[] = [accountId, code];
    const visitDate = dateClause("v.scheduled_at", filters, visitParams);
    const visitRow = await sqlOne<{ c: number }>(
      `select count(*)::int as c
       from visits v
       join leads l on l.id = v.lead_id and l.account_id = v.account_id
       where v.account_id=$1 and l.source=$2 ${visitDate}`,
      visitParams,
    );

    const enquiries = leads?.total_enquiries ?? 0;
    const converted = leads?.converted_leads ?? 0;
    const spendRow = spend.find((s) => s.source === code);
    const spendInr = spendRow && spendRow.spend_inr > 0 ? spendRow.spend_inr : null;
    const cpl =
      spendInr != null && enquiries > 0
        ? Math.round((spendInr / enquiries) * 100) / 100
        : null;

    rows.push({
      portal_code: code,
      published_listings: listings?.published_listings ?? 0,
      demo_listings: listings?.demo_listings ?? 0,
      total_enquiries: enquiries,
      unique_customers: leads?.unique_customers ?? 0,
      qualified_leads: leads?.qualified_leads ?? 0,
      site_visits: visitRow?.c ?? 0,
      converted_leads: converted,
      conversion_rate: enquiries ? Math.round((converted / enquiries) * 1000) / 10 : 0,
      cost_per_lead: cpl,
      spend_inr: spendInr,
      rank: 0,
    });
  }

  rows.sort((a, b) => {
    if (b.conversion_rate !== a.conversion_rate) return b.conversion_rate - a.conversion_rate;
    if (b.total_enquiries !== a.total_enquiries) return b.total_enquiries - a.total_enquiries;
    return b.published_listings - a.published_listings;
  });
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return rows;
}

async function getLeadsByPortalSeries(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId, [...PORTAL_CODES]];
  let where = `account_id=$1 and source = any($2::text[])`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and source = $${params.length}`;
  }
  const dc = dateClause("created_at", filters, params);
  return sql<{ portal: string; count: number }>(
    `select source as portal, count(*)::int as count
     from leads where ${where} ${dc}
     group by source order by count desc`,
    params,
  );
}

async function getMonthlyEnquiryTrends(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId, [...PORTAL_CODES]];
  let where = `account_id=$1 and source = any($2::text[])`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and source = $${params.length}`;
  }
  const dc = dateClause("created_at", filters, params);
  return sql<{ month: string; count: number }>(
    `select to_char(date_trunc('month', created_at), 'YYYY-MM') as month,
            count(*)::int as count
     from leads where ${where} ${dc}
     group by 1 order by 1`,
    params,
  );
}

async function getPropertyEnquiryPerformance(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId, [...PORTAL_CODES]];
  let where = `l.account_id=$1 and l.source = any($2::text[])`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and l.source = $${params.length}`;
  }
  const dc = dateClause("l.created_at", filters, params);
  return sql<{
    listing_id: string | null;
    property_code: string | null;
    title: string | null;
    enquiries: number;
    converted: number;
  }>(
    `select l.listing_id, li.property_code, li.title,
            count(*)::int as enquiries,
            count(*) filter (where l.status='converted')::int as converted
     from leads l
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where ${where} ${dc}
     group by l.listing_id, li.property_code, li.title
     order by enquiries desc
     limit 12`,
    params,
  );
}

async function getAgentLeadConversion(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId, [...PORTAL_CODES]];
  let where = `l.account_id=$1 and l.source = any($2::text[])`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and l.source = $${params.length}`;
  }
  const dc = dateClause("l.created_at", filters, params);
  return sql<{
    user_id: string | null;
    name: string | null;
    enquiries: number;
    converted: number;
    conversion_rate: number;
  }>(
    `select l.assigned_to_user_id as user_id, u.name,
            count(*)::int as enquiries,
            count(*) filter (where l.status='converted')::int as converted,
            case when count(*)=0 then 0
                 else round((count(*) filter (where l.status='converted')::numeric / count(*)) * 1000) / 10
            end as conversion_rate
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     where ${where} ${dc}
     group by l.assigned_to_user_id, u.name
     order by enquiries desc`,
    params,
  );
}

async function getPortalSiteVisits(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId, [...PORTAL_CODES]];
  let where = `v.account_id=$1 and l.source = any($2::text[])`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and l.source = $${params.length}`;
  }
  const dc = dateClause("v.scheduled_at", filters, params);
  return sql<{ portal: string; count: number }>(
    `select l.source as portal, count(*)::int as count
     from visits v
     join leads l on l.id = v.lead_id and l.account_id = v.account_id
     where ${where} ${dc}
     group by l.source
     order by count desc`,
    params,
  );
}

async function getPublicationTrends(accountId: string, filters: PortalAnalyticsFilters) {
  const params: unknown[] = [accountId];
  let where = `account_id=$1`;
  if (filters.portal && isPortalCode(filters.portal)) {
    params.push(filters.portal);
    where += ` and portal_code = $${params.length}`;
  }
  const dc = dateClause("created_at", filters, params);
  return sql<{ day: string; success: number; failed: number; demo: number }>(
    `select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
            count(*) filter (where status='success')::int as success,
            count(*) filter (where status='failed')::int as failed,
            count(*) filter (where status='demo')::int as demo
     from portal_sync_logs
     where ${where} ${dc}
     group by 1
     order by 1`,
    params,
  );
}

export async function getPortalSpendBySource(accountId: string, filters: PortalAnalyticsFilters = {}) {
  const params: unknown[] = [accountId];
  const dc = dateClause("created_at", filters, params);
  const rows = await sql<{ source: string; spend_inr: number }>(
    `select coalesce(source,'unknown') as source,
            coalesce(sum(spend_inr),0)::float as spend_inr
     from marketing_campaigns
     where account_id=$1 ${dc}
     group by coalesce(source,'unknown')`,
    params,
  );
  return rows.map((r) => ({
    source: r.source,
    spend_inr: Number(r.spend_inr) || 0,
  }));
}
