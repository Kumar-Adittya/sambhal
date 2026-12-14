import { ensureSeeded, sql, sqlOne } from "./db";
import { CLOSED_STATUSES, LOST_STATUSES } from "./crm/lead-statuses";
import type {
  Brochure,
  DashboardKpis,
  Lead,
  Listing,
  MicrositeSettings,
  PropertyComparison,
  PublicDealer,
  Quotation,
} from "./types";

export async function getDashboardKpis(accountId: string): Promise<DashboardKpis> {
  await ensureSeeded();
  const row = await sqlOne<{
    total_properties: number;
    active_listings: number;
    total_leads: number;
    new_leads_today: number;
    qualified_leads: number;
    visits_scheduled: number;
    visits_completed: number;
    pending_callbacks: number;
    quotations_sent: number;
    converted_leads: number;
    follow_up_required: number;
  }>(
    `select
      (select count(*)::int from listings where account_id=$1) as total_properties,
      (select count(*)::int from listings where account_id=$1 and active and availability not in ('sold','rented','unpublished')) as active_listings,
      (select count(*)::int from leads where account_id=$1) as total_leads,
      (select count(*)::int from leads where account_id=$1 and created_at::date = current_date) as new_leads_today,
      (select count(*)::int from leads where account_id=$1 and status in ('interested','site_visit_scheduled','follow_up_required','qualified','negotiation')) as qualified_leads,
      (select count(*)::int from visits where account_id=$1 and status='scheduled'
        and scheduled_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')) as visits_scheduled,
      (select count(*)::int from visits where account_id=$1 and status='completed') as visits_completed,
      (select count(*)::int from callback_requests where account_id=$1 and status='pending') as pending_callbacks,
      (select count(*)::int from quotations where account_id=$1 and status in ('sent','viewed','accepted')) as quotations_sent,
      (select count(*)::int from leads where account_id=$1 and status='converted') as converted_leads,
      (select count(*)::int from leads where account_id=$1 and status='follow_up_required') as follow_up_required`,
    [accountId],
  );
  const total = row?.total_leads || 0;
  const converted = row?.converted_leads || 0;
  const sources = await sql<{ source: string; count: number }>(
    `select coalesce(source_channel, source, 'unknown') as source, count(*)::int as count
     from leads where account_id=$1
     group by 1 order by count desc limit 12`,
    [accountId],
  );
  return {
    total_properties: row?.total_properties || 0,
    active_listings: row?.active_listings || 0,
    total_leads: total,
    new_leads_today: row?.new_leads_today || 0,
    qualified_leads: row?.qualified_leads || 0,
    hot_leads: 0, // deprecated Phase 8 — kept for type compat; UI should not display
    visits_scheduled: row?.visits_scheduled || 0,
    visits_completed: row?.visits_completed || 0,
    pending_callbacks: row?.pending_callbacks || 0,
    quotations_sent: row?.quotations_sent || 0,
    converted_leads: converted,
    conversion_rate: total ? Math.round((converted / total) * 1000) / 10 : 0,
    follow_up_required: row?.follow_up_required || 0,
    lead_sources: sources,
  };
}

export async function getListings(
  accountId: string,
  opts?: { q?: string; activeOnly?: boolean; limit?: number; offset?: number },
) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = "account_id = $1";
  if (opts?.activeOnly) where += " and active = true";
  if (opts?.q) {
    params.push(`%${opts.q}%`);
    where += ` and (title ilike $${params.length} or locality ilike $${params.length} or property_code ilike $${params.length})`;
  }
  const limit = Math.min(500, Math.max(1, opts?.limit ?? 200));
  const offset = Math.max(0, opts?.offset ?? 0);
  params.push(limit, offset);
  return sql<Listing>(
    `select * from listings where ${where}
     order by featured desc, updated_at desc
     limit $${params.length - 1} offset $${params.length}`,
    params,
  );
}

export async function getListing(accountId: string, id: string) {
  await ensureSeeded();
  return sqlOne<Listing>(`select * from listings where account_id=$1 and id=$2`, [accountId, id]);
}

export async function getLeads(
  accountId: string,
  opts?: {
    status?: string;
    score?: string;
    q?: string;
    source?: string;
    brandId?: string;
    limit?: number;
    offset?: number;
  },
) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = "l.account_id = $1 and l.archived_at is null";
  if (opts?.status) {
    params.push(opts.status);
    where += ` and l.status = $${params.length}`;
  }
  // score filter intentionally ignored (Phase 8 — scoring removed)
  if (opts?.source) {
    params.push(opts.source);
    where += ` and (l.source = $${params.length} or l.source_channel = $${params.length})`;
  }
  if (opts?.brandId) {
    params.push(opts.brandId);
    where += ` and l.brand_id = $${params.length}`;
  }
  if (opts?.q) {
    params.push(`%${opts.q}%`);
    where += ` and (l.name ilike $${params.length} or l.mobile ilike $${params.length} or coalesce(l.external_lead_id,'') ilike $${params.length})`;
  }
  const limit = Math.min(500, Math.max(1, opts?.limit ?? 200));
  const offset = Math.max(0, opts?.offset ?? 0);
  params.push(limit, offset);
  return sql<Lead>(
    `select l.*, u.name as assignee_name
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     where ${where}
     order by l.created_at desc
     limit $${params.length - 1} offset $${params.length}`,
    params,
  );
}

/** Counts behind the Leads page header and stage tabs, computed in one query. Archived leads are left out. */
export async function getLeadSummary(accountId: string) {
  await ensureSeeded();
  const row = await sqlOne<{
    total: number;
    open: number;
    fresh: number;
    follow_up: number;
    site_visit: number;
    interested: number;
    converted: number;
    archived: number;
    pipeline_value: string | number | null;
    sources: string[] | null;
  }>(
    `select count(*) filter (where archived_at is null)::int as total,
            count(*) filter (where archived_at is null and not (status = any($2::text[])))::int as open,
            count(*) filter (where archived_at is null and status = 'new')::int as fresh,
            count(*) filter (where archived_at is null and status = 'follow_up_required')::int as follow_up,
            count(*) filter (where archived_at is null and status = 'site_visit_scheduled')::int as site_visit,
            count(*) filter (where archived_at is null and status = 'interested')::int as interested,
            count(*) filter (where archived_at is null and status = 'converted')::int as converted,
            count(*) filter (where archived_at is not null)::int as archived,
            coalesce(sum(budget_max) filter (where archived_at is null and not (status = any($2::text[]))), 0) as pipeline_value,
            array_remove(array_agg(distinct nullif(source, '')), null) as sources
     from leads where account_id = $1`,
    [accountId, [...CLOSED_STATUSES]],
  );
  return {
    total: row?.total ?? 0,
    open: row?.open ?? 0,
    fresh: row?.fresh ?? 0,
    followUp: row?.follow_up ?? 0,
    siteVisit: row?.site_visit ?? 0,
    interested: row?.interested ?? 0,
    converted: row?.converted ?? 0,
    archived: row?.archived ?? 0,
    pipelineValue: Number(row?.pipeline_value || 0),
    sources: row?.sources ?? [],
  };
}

export type LeadListFilters = {
  status?: string;
  source?: string;
  q?: string;
  /** Agent id, or "unassigned". */
  agent?: string;
  /** Linked property (listing) id, or "none" for leads with no property. */
  listing?: string;
  /** Inclusive YYYY-MM-DD created_at lower bound (IST calendar day). */
  from?: string;
  /** Inclusive YYYY-MM-DD created_at upper bound (IST calendar day). */
  to?: string;
  /**
   * Narrow to one Insights number, so a click on a number shows exactly the leads behind it:
   *  open    = not Converted / Lost / Not Interested / Opted out
   *  overdue = open with a follow-up time already passed
   *  visit   = has at least one site visit that is not cancelled
   *  lost    = Lost or Not Interested
   */
  show?: LeadInsightFilter;
  archived?: boolean;
};

export const LEAD_INSIGHT_FILTERS = ["open", "overdue", "visit", "lost"] as const;
export type LeadInsightFilter = (typeof LEAD_INSIGHT_FILTERS)[number];

/** WHERE clause shared by the Leads list and the By agent numbers, so both always agree. */
export function buildLeadFilter(accountId: string, opts: LeadListFilters) {
  const params: unknown[] = [accountId];
  let where = `l.account_id = $1 and l.archived_at is ${opts.archived ? "not null" : "null"}`;
  if (opts.status) {
    params.push(opts.status);
    where += ` and l.status = $${params.length}`;
  }
  if (opts.source) {
    params.push(opts.source);
    where += ` and l.source = $${params.length}`;
  }
  if (opts.agent === "unassigned") {
    where += ` and l.assigned_to_user_id is null`;
  } else if (opts.agent) {
    params.push(opts.agent);
    where += ` and l.assigned_to_user_id::text = $${params.length}`;
  }
  if (opts.listing === "none") {
    where += ` and l.listing_id is null`;
  } else if (opts.listing) {
    params.push(opts.listing);
    where += ` and l.listing_id::text = $${params.length}`;
  }
  if (opts.show) {
    const closed = `('${CLOSED_STATUSES.join("','")}')`;
    const lost = `('${LOST_STATUSES.join("','")}')`;
    if (opts.show === "open") where += ` and l.status not in ${closed}`;
    else if (opts.show === "overdue")
      where += ` and l.status not in ${closed} and l.follow_up_at is not null and l.follow_up_at < now()`;
    else if (opts.show === "lost") where += ` and l.status in ${lost}`;
    else if (opts.show === "visit")
      where += ` and exists (select 1 from visits v where v.account_id = l.account_id and v.lead_id = l.id and v.status <> 'cancelled')`;
  }
  const q = opts.q?.trim();
  if (q) {
    // Treat the search text literally (no % or _ wildcards), like the old in-memory match.
    const literal = q.replace(/[\\%_]/g, (c) => "\\" + c);
    params.push(`%${literal}%`);
    const p = `$${params.length}`;
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 5) {
      params.push(`%${digits}%`);
      const dp = `$${params.length}`;
      where += ` and (coalesce(l.name,'') ilike ${p} or coalesce(l.mobile,'') ilike ${p}
        or regexp_replace(coalesce(l.mobile,''), '\\D', '', 'g') like ${dp}
        or regexp_replace(coalesce(l.whatsapp_number,''), '\\D', '', 'g') like ${dp}
        or coalesce(l.preferred_location,'') ilike ${p} or coalesce(l.email,'') ilike ${p}
        or coalesce(l.external_lead_id,'') ilike ${p})`;
    } else {
      where += ` and (coalesce(l.name,'') ilike ${p} or coalesce(l.mobile,'') ilike ${p}
        or coalesce(l.preferred_location,'') ilike ${p} or coalesce(l.email,'') ilike ${p}
        or coalesce(l.external_lead_id,'') ilike ${p})`;
    }
  }
  const day = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (day(opts.from)) {
    params.push(opts.from);
    where += ` and (l.created_at at time zone 'Asia/Kolkata')::date >= $${params.length}::date`;
  }
  if (day(opts.to)) {
    params.push(opts.to);
    where += ` and (l.created_at at time zone 'Asia/Kolkata')::date <= $${params.length}::date`;
  }
  return { where, params };
}

export type AgentMetric = {
  user_id: string | null;
  name: string | null;
  assigned: number;
  active: number;
  converted: number;
  lost: number;
  overdue_follow_ups: number;
  /** converted ÷ assigned, %; null when no leads. */
  conversion_rate: number | null;
};

/**
 * Per-agent workload and results for the Leads page, using the same filters as
 * the list below it. Definitions:
 *  assigned  = leads owned by the agent (not archived)
 *  active    = assigned and not Converted / Lost / Not Interested / Opted out
 *  converted = status Converted
 *  lost      = status Lost or Not Interested
 *  overdue   = active with a follow-up time already passed
 */
export async function getAgentMetrics(
  accountId: string,
  opts: Omit<LeadListFilters, "agent" | "archived"> = {},
): Promise<AgentMetric[]> {
  await ensureSeeded();
  const { where, params } = buildLeadFilter(accountId, opts);
  const closedRef = `$${params.length + 1}`;
  const lostRef = `$${params.length + 2}`;
  const rows = await sql<Omit<AgentMetric, "conversion_rate">>(
    `select l.assigned_to_user_id as user_id, u.name,
            count(*)::int as assigned,
            count(*) filter (where not (l.status = any(${closedRef}::text[])))::int as active,
            count(*) filter (where l.status = 'converted')::int as converted,
            count(*) filter (where l.status = any(${lostRef}::text[]))::int as lost,
            count(*) filter (where not (l.status = any(${closedRef}::text[]))
                               and l.follow_up_at is not null and l.follow_up_at < now())::int as overdue_follow_ups
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     where ${where}
     group by l.assigned_to_user_id, u.name
     order by (l.assigned_to_user_id is null) asc, count(*) desc, u.name asc`,
    [...params, [...CLOSED_STATUSES], [...LOST_STATUSES]],
  );
  return rows.map((r) => ({
    ...r,
    conversion_rate: r.assigned ? Math.round((r.converted / r.assigned) * 1000) / 10 : null,
  }));
}

/**
 * One page of the Leads list, filtered and paged in the database. Search matches
 * name, mobile, location, email and portal lead id (same fields as before);
 * open leads come first, then newest first.
 */
export async function searchLeads(
  accountId: string,
  opts: LeadListFilters & { page: number; pageSize: number },
) {
  await ensureSeeded();
  const { where, params } = buildLeadFilter(accountId, opts);
  const countRow = await sqlOne<{ c: number }>(
    `select count(*)::int as c from leads l where ${where}`,
    params,
  );
  const total = countRow?.c ?? 0;
  const pageSize = Math.max(1, opts.pageSize);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page), totalPages);
  const start = (page - 1) * pageSize;
  const rows = await sql<Lead>(
    `select l.*, u.name as assignee_name, li.property_code, li.title as listing_title
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where ${where}
     order by ${opts.archived ? "l.archived_at desc" : "(l.status in ('converted','lost','not_interested')) asc, l.created_at desc"}
     limit $${params.length + 1} offset $${params.length + 2}`,
    [...params, pageSize, start],
  );
  return {
    rows,
    total,
    totalPages,
    page,
    pageSize,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(start + pageSize, total),
  };
}

export async function getLead(accountId: string, id: string) {
  await ensureSeeded();
  return sqlOne<Lead>(
    `select l.*, li.title as listing_title, li.property_code, u.name as assignee_name
     from leads l
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     left join portal_users u on u.id = l.assigned_to_user_id
     where l.account_id=$1 and l.id=$2`,
    [accountId, id],
  );
}

export async function getAccountAgents(accountId: string) {
  await ensureSeeded();
  return sql<{ id: string; name: string; email: string }>(
    `select id, name, email from portal_users
     where account_id=$1 and active=true
     order by created_at asc`,
    [accountId],
  );
}

export async function getLeadActivities(accountId: string, leadId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    activity_type: string;
    body: string | null;
    created_at: string;
  }>(
    `select id, activity_type, body, created_at from lead_activities
     where account_id=$1 and lead_id=$2 order by created_at desc`,
    [accountId, leadId],
  );
}

export async function getMicrosite(accountId: string) {
  await ensureSeeded();
  return sqlOne<MicrositeSettings>(`select * from microsite_settings where account_id=$1`, [
    accountId,
  ]);
}

export async function getQuotations(
  accountId: string,
  opts?: { q?: string; limit?: number },
) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = `where q.account_id=$1`;
  if (opts?.q?.trim()) {
    params.push(`%${opts.q.trim()}%`);
    where += ` and (
      q.quotation_number ilike $${params.length}
      or coalesce(q.recipient_name,'') ilike $${params.length}
      or coalesce(l.title,'') ilike $${params.length}
    )`;
  }
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 200);
  params.push(limit);
  return sql<
    Quotation & {
      listing_title: string | null;
      recipient_name: string | null;
    }
  >(
    `select q.*, l.title as listing_title
     from quotations q
     left join listings l on l.id = q.listing_id and l.account_id = q.account_id
     ${where}
     order by q.updated_at desc
     limit $${params.length}`,
    params,
  );
}

export async function getQuotation(accountId: string, id: string) {
  await ensureSeeded();
  return sqlOne<Quotation>(`select * from quotations where account_id=$1 and id=$2`, [
    accountId,
    id,
  ]);
}

/** Most recently updated quotation linked to this lead (primary linked quotation). */
export async function getLeadLinkedQuotation(accountId: string, leadId: string) {
  await ensureSeeded();
  return sqlOne<{
    id: string;
    quotation_number: string;
    status: string;
    total: number | null;
    recipient_name: string | null;
    validity_date: string | null;
    listing_title: string | null;
  }>(
    `select q.id, q.quotation_number, q.status, q.total, q.recipient_name,
            q.validity_date::text as validity_date, l.title as listing_title
     from quotations q
     left join listings l on l.id = q.listing_id and l.account_id = q.account_id
     where q.account_id=$1 and q.lead_id=$2
     order by q.updated_at desc
     limit 1`,
    [accountId, leadId],
  );
}

export async function getVisits(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    customer_name: string;
    customer_phone: string;
    scheduled_at: string;
    status: string;
    outcome: string | null;
    notes: string | null;
    listing_id: string | null;
    listing_title: string | null;
  }>(
    `select v.*, l.title as listing_title
     from visits v
     left join listings l on l.id = v.listing_id
     where v.account_id=$1
     order by v.scheduled_at asc`,
    [accountId],
  );
}

/** The lead's still-scheduled visit, if any (what the lead status form reschedules). */
export async function getLeadOpenVisit(accountId: string, leadId: string) {
  await ensureSeeded();
  return sqlOne<{ id: string; scheduled_at: string | Date; listing_id: string | null }>(
    `select id, scheduled_at, listing_id from visits
     where account_id=$1 and lead_id=$2 and status='scheduled'
     order by scheduled_at desc limit 1`,
    [accountId, leadId],
  );
}

export async function getCallbacks(accountId: string, status?: string) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = "account_id = $1";
  if (status) {
    params.push(status);
    where += ` and status = $${params.length}`;
  }
  return sql<{
    id: string;
    customer_name: string;
    phone: string;
    preferred_at: string | null;
    query: string | null;
    status: string;
    notes: string | null;
    created_at: string;
  }>(
    `select * from callback_requests where ${where} order by preferred_at nulls last, created_at desc`,
    params,
  );
}

export async function getConversations(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    wa_id: string;
    customer_name: string | null;
    status: string;
    inbox_status: string | null;
    unread_count: number;
    human_takeover_until: string | null;
    last_message_at: string | null;
    assigned_to_user_id: string | null;
    lead_id: string | null;
    labels: string[] | null;
    follow_up_required: boolean;
    property_context_id: string | null;
  }>(
    `select id, wa_id, customer_name, status, inbox_status, unread_count, human_takeover_until,
            last_message_at, assigned_to_user_id, lead_id, labels, follow_up_required,
            property_context_id
     from conversations where account_id=$1
     order by coalesce(last_message_at, created_at) desc`,
    [accountId],
  );
}

export async function getConversationMessages(accountId: string, conversationId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    direction: string;
    body: string;
    is_automated: boolean;
    created_at: string;
    delivery_status: string | null;
    error_message: string | null;
    attachment_url: string | null;
    attachment_type: string | null;
    provider_message_id: string | null;
  }>(
    `select id, direction, body, is_automated, created_at,
            delivery_status, error_message, attachment_url, attachment_type, provider_message_id
     from conversation_messages
     where account_id=$1 and conversation_id=$2
     order by created_at asc`,
    [accountId, conversationId],
  );
}

export async function getQuickReplies(accountId: string) {
  await ensureSeeded();
  return sql<{ id: string; title: string; body: string }>(
    `select id, title, body from quick_replies where account_id=$1 order by title`,
    [accountId],
  );
}

export async function getAutomationRules(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    name: string;
    trigger_key: string;
    wait_hours: number;
    template_name: string | null;
    enabled: boolean;
    template_key: string | null;
    category: string | null;
    description: string | null;
    channel: string | null;
    max_attempts: number;
    stop_on: string[] | null;
    config: Record<string, unknown> | null;
  }>(
    `select id, name, trigger_key, wait_hours, template_name, enabled,
            template_key, category, description, channel, max_attempts, stop_on, config
     from automation_rules where account_id=$1
     order by category nulls last, name`,
    [accountId],
  );
}

export async function getAutomationLogs(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    rule_id: string | null;
    status: string;
    detail: string | null;
    created_at: string;
    rule_name: string | null;
    template_key: string | null;
    trigger_event: string | null;
    channel: string | null;
    message_preview: string | null;
    lead_name: string | null;
    next_action: string | null;
    explanation: Record<string, unknown> | null;
  }>(
    `select l.*, r.name as rule_name, r.template_key
     from automation_execution_logs l
     left join automation_rules r on r.id = l.rule_id
     where l.account_id=$1
     order by l.created_at desc
     limit 80`,
    [accountId],
  );
}

export async function getComparisons(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    share_token: string;
    listing_ids: string[];
    created_at: string;
  }>(
    `select id, share_token, listing_ids, created_at
     from property_comparisons where account_id=$1 order by created_at desc`,
    [accountId],
  );
}

export async function getBrochures(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    listing_id: string;
    public_token: string;
    download_count: number;
    generated_at: string;
    listing_title: string | null;
  }>(
    `select b.*, l.title as listing_title
     from brochures b
     left join listings l on l.id = b.listing_id
     where b.account_id=$1
     order by b.generated_at desc`,
    [accountId],
  );
}

export async function getQrCodes(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    listing_id: string | null;
    kind: string;
    target_url: string;
    template_id: string;
    scan_count: number;
    enquiry_count: number;
    created_at: string;
    listing_title: string | null;
  }>(
    `select q.*, coalesce(q.template_id, 'classic') as template_id, l.title as listing_title
     from property_qr_codes q
     left join listings l on l.id = q.listing_id
     where q.account_id=$1
     order by q.created_at desc`,
    [accountId],
  );
}

export async function getCampaigns(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    name: string;
    source: string;
    medium: string | null;
    campaign_key: string;
    spend_inr: number;
    created_at: string;
    channel: string | null;
    status: string;
    scheduled_at: string | null;
    message_subject: string | null;
    message_body: string | null;
    audience_source: string | null;
    audience_count: number;
    sent_count: number;
    failed_count: number;
    template_id: string | null;
    event_count: number;
    lead_count: number;
    estimated_cost_paise?: number | string | null;
    actual_cost_paise?: number | string | null;
    last_skip_reason?: string | null;
  }>(
    `select c.*,
      coalesce(c.channel, 'whatsapp') as channel,
      coalesce(c.status, 'draft') as status,
      coalesce(c.audience_count, 0) as audience_count,
      coalesce(c.sent_count, 0) as sent_count,
      coalesce(c.failed_count, 0) as failed_count,
      (select count(*)::int from campaign_events e where e.campaign_id=c.id) as event_count,
      (select count(*)::int from leads ld where ld.campaign_id=c.id) as lead_count,
      (select a.skip_reason from campaign_audience a
        where a.campaign_id=c.id and a.account_id=c.account_id
          and a.skip_reason is not null
        order by a.sent_at desc nulls last, a.created_at desc
        limit 1) as last_skip_reason
     from marketing_campaigns c
     where c.account_id=$1
       and coalesce(c.channel, 'whatsapp') in ('whatsapp', 'email', 'sms')
     order by c.created_at desc`,
    [accountId],
  );
}

export async function getCampaignMessageTemplates(accountId: string, channel?: string) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = "account_id = $1 and active = true";
  if (channel) {
    params.push(channel);
    where += ` and channel = $${params.length}`;
  }
  return sql<{
    id: string;
    account_id: string;
    channel: string;
    name: string;
    subject: string | null;
    body: string;
    description: string | null;
    active: boolean;
    created_at: string;
    updated_at: string;
  }>(
    `select * from campaign_message_templates
     where ${where}
     order by channel, name`,
    params,
  );
}

export async function getCampaignAudienceContacts(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    name: string;
    mobile: string;
    whatsapp_number: string | null;
    email: string | null;
    consent: boolean;
    status: string;
    score_label: string;
    source: string;
  }>(
    `select id, name, mobile, whatsapp_number, email, consent, status,
            coalesce(score_label,'') as score_label, source
     from leads
     where account_id=$1
     order by created_at desc`,
    [accountId],
  );
}

export async function getCampaignAudience(accountId: string, campaignId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    name: string | null;
    phone: string | null;
    email: string | null;
    status: string;
    skip_reason: string | null;
    sent_at: string | null;
    lead_id: string | null;
  }>(
    `select id, name, phone, email, status, skip_reason, sent_at, lead_id
     from campaign_audience
     where account_id=$1 and campaign_id=$2
     order by created_at`,
    [accountId, campaignId],
  );
}

export async function getLeadChart(accountId: string, days = 14) {
  await ensureSeeded();
  return sql<{ day: string; count: number }>(
    `select to_char(created_at::date, 'YYYY-MM-DD') as day, count(*)::int as count
     from leads
     where account_id=$1 and created_at >= current_date - ($2::int || ' days')::interval
     group by created_at::date
     order by day`,
    [accountId, days],
  );
}

export async function getWebsiteEventStats(accountId: string) {
  await ensureSeeded();
  return sql<{ event_type: string; count: number }>(
    `select event_type, count(*)::int as count
     from website_events where account_id=$1
     group by event_type order by count desc`,
    [accountId],
  );
}

export async function getPublicDealer(slug: string) {
  await ensureSeeded();
  return sqlOne<PublicDealer & { is_demo?: boolean }>(
    `select
       a.id as account_id,
       a.slug,
       a.is_demo,
       p.business_name,
       p.owner_name,
       p.mobile,
       p.whatsapp_number,
       p.email,
       p.business_address,
       p.city,
       coalesce(m.logo_url, p.logo_url) as logo_url,
       p.profile_photo_url,
       p.maps_url,
       p.description,
       m.template_id,
       m.primary_color,
       m.accent_color,
       m.banner_images,
       m.favicon_url,
       m.contact_phone,
       m.contact_email,
       m.contact_whatsapp,
       m.website_path,
       m.sections,
       m.hero_title,
       m.hero_subtitle,
       m.about_text,
       m.why_choose_us,
       m.testimonials,
       m.seo_title,
       m.seo_description,
       m.published
     from accounts a
     join dealer_profiles p on p.account_id = a.id
     join microsite_settings m on m.account_id = a.id
     where a.slug = $1 and m.published = true`,
    [slug],
  );
}

export async function getPublicListings(
  accountId: string,
  filters?: Record<string, string | undefined>,
) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where =
    "account_id = $1 and active = true and availability not in ('sold','rented','unpublished')";

  const add = (clause: string, value?: string) => {
    if (!value) return;
    params.push(value);
    where += ` and ${clause.replace("?", `$${params.length}`)}`;
  };

  // Exact city match (case-insensitive) so dropdown filters don't partial-match other cities.
  if (filters?.city?.trim()) {
    params.push(filters.city.trim());
    where += ` and lower(trim(city)) = lower(trim($${params.length}))`;
  }
  add("locality ilike ?", filters?.locality ? `%${filters.locality}%` : undefined);
  add("property_type ilike ?", filters?.property_type ? `%${filters.property_type}%` : undefined);
  add("listing_type = ?", filters?.listing_type);
  add("category = ?", filters?.category);
  add("bhk = ?", filters?.bhk);
  add("furnishing ilike ?", filters?.furnishing ? `%${filters.furnishing}%` : undefined);
  add("availability = ?", filters?.availability);

  if (filters?.min_budget) {
    params.push(Number(filters.min_budget));
    where += ` and price >= $${params.length}`;
  }
  if (filters?.max_budget) {
    params.push(Number(filters.max_budget));
    where += ` and price <= $${params.length}`;
  }

  if (filters?.q) {
    params.push(`%${filters.q}%`);
    where += ` and (title ilike $${params.length} or locality ilike $${params.length} or property_code ilike $${params.length} or city ilike $${params.length})`;
  }

  let order = "featured desc, created_at desc";
  if (filters?.sort === "price_asc") order = "price asc";
  if (filters?.sort === "price_desc") order = "price desc";
  if (filters?.sort === "newest") order = "created_at desc";

  return sql<Listing>(`select * from listings where ${where} order by ${order}`, params);
}

export async function getPublicListing(accountId: string, id: string) {
  await ensureSeeded();
  return sqlOne<Listing>(
    `select * from listings
     where account_id = $1 and id = $2 and active = true
       and availability not in ('sold','rented','unpublished')`,
    [accountId, id],
  );
}

export async function getComparisonByToken(accountId: string, token: string) {
  await ensureSeeded();
  return sqlOne<PropertyComparison>(
    `select * from property_comparisons where account_id = $1 and share_token = $2`,
    [accountId, token],
  );
}

export async function getBrochureByToken(accountId: string, token: string) {
  await ensureSeeded();
  return sqlOne<Brochure>(
    `select * from brochures where account_id = $1 and public_token = $2`,
    [accountId, token],
  );
}

export async function getListingsByIds(accountId: string, ids: string[]) {
  await ensureSeeded();
  if (!ids.length) return [] as Listing[];
  const params: unknown[] = [accountId, ...ids];
  const placeholders = ids.map((_, i) => `$${i + 2}`).join(",");
  return sql<Listing>(
    `select * from listings where account_id = $1 and id in (${placeholders})`,
    params,
  );
}

export async function trackWebsiteEvent(input: {
  accountId: string;
  eventType: string;
  path?: string;
  listingId?: string | null;
  source?: string | null;
  campaignKey?: string | null;
  meta?: Record<string, unknown>;
}) {
  await ensureSeeded();
  await sql(
    `insert into website_events (account_id, event_type, path, listing_id, source, campaign_key, meta)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      input.accountId,
      input.eventType,
      input.path ?? null,
      input.listingId ?? null,
      input.source ?? "website",
      input.campaignKey ?? null,
      JSON.stringify(input.meta ?? {}),
    ],
  );
}

