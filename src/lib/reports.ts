import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDashboardKpis, getLeadChart, getWebsiteEventStats } from "@/lib/queries";

export type ReportType =
  | "overall"
  | "leads"
  | "inventory"
  | "visits"
  | "callbacks"
  | "quotations"
  | "campaigns_attribution"
  | "campaigns_messaging"
  | "website"
  | "qr"
  | "whatsapp"
  | "automations"
  | "brochures"
  | "comparisons"
  | "funnel"
  | "campaign_audience"
  | "portal_performance"
  | "portal_lead_source"
  | "portal_publication_history"
  | "portal_integration_errors";

export type ReportDefinition = {
  id: ReportType;
  label: string;
  description: string;
  category: "overview" | "crm" | "operations" | "marketing" | "digital";
  detail: boolean;
};

export const REPORT_CATALOG: ReportDefinition[] = [
  {
    id: "overall",
    label: "Overall business summary",
    description: "Cross-module KPIs, funnel, and health snapshot",
    category: "overview",
    detail: false,
  },
  {
    id: "funnel",
    label: "Conversion funnel",
    description: "Leads → visits → quotations → converted",
    category: "overview",
    detail: false,
  },
  {
    id: "leads",
    label: "Leads CRM",
    description: "Lead list with status, score, source, intent",
    category: "crm",
    detail: true,
  },
  {
    id: "inventory",
    label: "Inventory",
    description: "Listings by type, availability, price, source",
    category: "crm",
    detail: true,
  },
  {
    id: "visits",
    label: "Site visits",
    description: "Scheduled and completed visits with outcomes",
    category: "operations",
    detail: true,
  },
  {
    id: "callbacks",
    label: "Callbacks",
    description: "Callback queue with preferred times and status",
    category: "operations",
    detail: true,
  },
  {
    id: "quotations",
    label: "Quotations",
    description: "Quotation pipeline, totals, and statuses",
    category: "operations",
    detail: true,
  },
  {
    id: "whatsapp",
    label: "WhatsApp inbox",
    description: "Conversations and message volume",
    category: "operations",
    detail: true,
  },
  {
    id: "automations",
    label: "Automations",
    description: "Rules enabled and recent execution logs",
    category: "operations",
    detail: true,
  },
  {
    id: "campaigns_attribution",
    label: "Campaign attribution",
    description: "Spend, events, leads, cost per lead",
    category: "marketing",
    detail: true,
  },
  {
    id: "campaigns_messaging",
    label: "Message campaigns",
    description: "WhatsApp / Email / SMS campaigns and delivery",
    category: "marketing",
    detail: true,
  },
  {
    id: "campaign_audience",
    label: "Campaign audience delivery",
    description: "Recipient-level send status across campaigns",
    category: "marketing",
    detail: true,
  },
  {
    id: "website",
    label: "Microsite & website events",
    description: "Page views, CTAs, form submits, QR scans",
    category: "digital",
    detail: true,
  },
  {
    id: "qr",
    label: "QR codes",
    description: "Poster kinds, templates, scans, enquiries",
    category: "digital",
    detail: true,
  },
  {
    id: "brochures",
    label: "Brochures",
    description: "Generated brochures and download counts",
    category: "digital",
    detail: true,
  },
  {
    id: "comparisons",
    label: "Property comparisons",
    description: "Shared comparison links and listing counts",
    category: "digital",
    detail: true,
  },
  {
    id: "portal_performance",
    label: "Portal performance",
    description: "Published listings, enquiries, conversion by portal",
    category: "marketing",
    detail: true,
  },
  {
    id: "portal_lead_source",
    label: "Portal lead source",
    description: "Portal-sourced CRM leads with external ids",
    category: "crm",
    detail: true,
  },
  {
    id: "portal_publication_history",
    label: "Publication history",
    description: "Portal listing publication statuses and external ids",
    category: "operations",
    detail: true,
  },
  {
    id: "portal_integration_errors",
    label: "Integration error report",
    description: "Failed sync logs and job errors by portal",
    category: "operations",
    detail: true,
  },
];

export type DateRange = { from?: string | null; to?: string | null };

export type CustomReportResult = {
  type: ReportType;
  title: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | boolean | null>[];
  summary?: Record<string, string | number>;
};

function dateClause(
  column: string,
  range: DateRange,
  params: unknown[],
): string {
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

function toCsv(columns: { key: string; label: string }[], rows: Record<string, unknown>[]) {
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = columns.map((c) => escape(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => escape(r[c.key])).join(",")).join("\n");
  return `${header}\n${body}\n`;
}

export function reportToCsv(result: CustomReportResult) {
  return toCsv(result.columns, result.rows);
}

export async function getOverallReport(accountId: string, range: DateRange = {}) {
  await ensureSeeded();
  const days =
    range.from && range.to
      ? Math.max(
          1,
          Math.ceil(
            (new Date(range.to).getTime() - new Date(range.from).getTime()) /
              (1000 * 60 * 60 * 24),
          ) + 1,
        )
      : 30;

  const leadParams: unknown[] = [accountId];
  const leadDate = dateClause("created_at", range, leadParams);
  const visitParams: unknown[] = [accountId];
  const visitDate = dateClause("scheduled_at", range, visitParams);
  const cbParams: unknown[] = [accountId];
  const cbDate = dateClause("created_at", range, cbParams);
  const qParams: unknown[] = [accountId];
  const qDate = dateClause("created_at", range, qParams);
  const campParams: unknown[] = [accountId];
  const campDate = dateClause("created_at", range, campParams);

  const [
    kpis,
    chart,
    events,
    leadsByStatus,
    leadsBySource,
    leadsByScore,
    listingsByType,
    listingsByAvail,
    visitsByStatus,
    callbacksByStatus,
    quotationsByStatus,
    messagingCampaigns,
    attributionSpend,
    qrStats,
    inbox,
    messages,
    automations,
    assets,
    templates,
  ] = await Promise.all([
    getDashboardKpis(accountId),
    getLeadChart(accountId, days),
    getWebsiteEventStats(accountId),
    sql<{ key: string; count: number }>(
      `select status as key, count(*)::int as count from leads
       where account_id=$1 ${leadDate} group by status order by count desc`,
      leadParams,
    ),
    sql<{ key: string; count: number }>(
      `select coalesce(source,'unknown') as key, count(*)::int as count from leads
       where account_id=$1 ${leadDate} group by source order by count desc`,
      leadParams,
    ),
    sql<{ key: string; count: number }>(
      `select coalesce(score_label,'unknown') as key, count(*)::int as count from leads
       where account_id=$1 ${leadDate} group by score_label order by count desc`,
      leadParams,
    ),
    sql<{ key: string; count: number }>(
      `select coalesce(property_type,'unknown') as key, count(*)::int as count from listings
       where account_id=$1 group by property_type order by count desc`,
      [accountId],
    ),
    sql<{ key: string; count: number }>(
      `select coalesce(availability,'unknown') as key, count(*)::int as count from listings
       where account_id=$1 group by availability order by count desc`,
      [accountId],
    ),
    sql<{ key: string; count: number }>(
      `select status as key, count(*)::int as count from visits
       where account_id=$1 ${visitDate} group by status order by count desc`,
      visitParams,
    ),
    sql<{ key: string; count: number }>(
      `select status as key, count(*)::int as count from callback_requests
       where account_id=$1 ${cbDate} group by status order by count desc`,
      cbParams,
    ),
    sql<{ key: string; count: number; total: number }>(
      `select status as key, count(*)::int as count, coalesce(sum(total),0)::float as total
       from quotations where account_id=$1 ${qDate}
       group by status order by count desc`,
      qParams,
    ),
    sql<{
      channel: string;
      status: string;
      count: number;
      audience: number;
      sent: number;
    }>(
      `select coalesce(channel,'attribution') as channel, coalesce(status,'draft') as status,
              count(*)::int as count,
              coalesce(sum(audience_count),0)::int as audience,
              coalesce(sum(sent_count),0)::int as sent
       from marketing_campaigns
       where account_id=$1 and coalesce(channel,'attribution') in ('whatsapp','email','sms')
         ${campDate}
       group by channel, status
       order by channel, status`,
      campParams,
    ),
    sqlOne<{ spend: number; campaigns: number; leads: number }>(
      `select coalesce(sum(spend_inr),0)::float as spend,
              count(*)::int as campaigns,
              coalesce(sum((select count(*)::int from leads ld where ld.campaign_id=c.id)),0)::int as leads
       from marketing_campaigns c
       where account_id=$1 and coalesce(channel,'attribution') = 'attribution'`,
      [accountId],
    ),
    sql<{
      kind: string;
      count: number;
      scans: number;
      enquiries: number;
    }>(
      `select coalesce(kind,'property') as kind, count(*)::int as count,
              coalesce(sum(scan_count),0)::int as scans,
              coalesce(sum(enquiry_count),0)::int as enquiries
       from property_qr_codes where account_id=$1
       group by kind order by scans desc`,
      [accountId],
    ),
    sqlOne<{ conversations: number; open_count: number; unread: number }>(
      `select count(*)::int as conversations,
              count(*) filter (where status is distinct from 'closed')::int as open_count,
              coalesce(sum(unread_count),0)::int as unread
       from conversations where account_id=$1`,
      [accountId],
    ),
    sqlOne<{ total: number; inbound: number; outbound: number }>(
      `select count(*)::int as total,
              count(*) filter (where direction='inbound')::int as inbound,
              count(*) filter (where direction='outbound')::int as outbound
       from conversation_messages where account_id=$1`,
      [accountId],
    ),
    sqlOne<{ rules: number; enabled: number; logs: number }>(
      `select
         (select count(*)::int from automation_rules where account_id=$1) as rules,
         (select count(*)::int from automation_rules where account_id=$1 and enabled) as enabled,
         (select count(*)::int from automation_execution_logs where account_id=$1) as logs`,
      [accountId],
    ),
    sqlOne<{ brochures: number; downloads: number; comparisons: number }>(
      `select
         (select count(*)::int from brochures where account_id=$1) as brochures,
         (select coalesce(sum(download_count),0)::int from brochures where account_id=$1) as downloads,
         (select count(*)::int from property_comparisons where account_id=$1) as comparisons`,
      [accountId],
    ),
    sqlOne<{ count: number }>(
      `select count(*)::int as count from campaign_message_templates
       where account_id=$1 and active=true`,
      [accountId],
    ),
  ]);

  const funnel = [
    { stage: "Leads", count: kpis.total_leads },
    { stage: "Qualified", count: kpis.qualified_leads },
    { stage: "Visits completed", count: kpis.visits_completed },
    { stage: "Quotations sent", count: kpis.quotations_sent },
    { stage: "Converted", count: kpis.converted_leads },
  ];

  return {
    kpis: {
      ...kpis,
      attribution_spend: attributionSpend?.spend || 0,
      attribution_campaigns: attributionSpend?.campaigns || 0,
      attribution_leads: attributionSpend?.leads || 0,
      qr_scans: qrStats.reduce((s, r) => s + r.scans, 0),
      qr_enquiries: qrStats.reduce((s, r) => s + r.enquiries, 0),
      conversations: inbox?.conversations || 0,
      unread_messages: inbox?.unread || 0,
      wa_messages: messages?.total || 0,
      automation_rules: automations?.rules || 0,
      automation_enabled: automations?.enabled || 0,
      brochures: assets?.brochures || 0,
      brochure_downloads: assets?.downloads || 0,
      comparisons: assets?.comparisons || 0,
      message_templates: templates?.count || 0,
      website_events: events.reduce((s, e) => s + e.count, 0),
    },
    funnel,
    chart,
    events,
    breakdowns: {
      leadsByStatus,
      leadsBySource,
      leadsByScore,
      listingsByType,
      listingsByAvail,
      visitsByStatus,
      callbacksByStatus,
      quotationsByStatus,
      messagingCampaigns,
      qrStats,
      inbox: {
        conversations: inbox?.conversations || 0,
        open: inbox?.open_count || 0,
        unread: inbox?.unread || 0,
        messages: messages?.total || 0,
        inbound: messages?.inbound || 0,
        outbound: messages?.outbound || 0,
      },
      automations: automations || { rules: 0, enabled: 0, logs: 0 },
      assets: assets || { brochures: 0, downloads: 0, comparisons: 0 },
    },
  };
}

export async function runCustomReport(
  accountId: string,
  type: ReportType,
  range: DateRange = {},
): Promise<CustomReportResult> {
  await ensureSeeded();
  const def = REPORT_CATALOG.find((r) => r.id === type) || REPORT_CATALOG[0];

  if (type === "overall") {
    const overall = await getOverallReport(accountId, range);
    const rows = Object.entries(overall.kpis).map(([metric, value]) => ({
      metric,
      value: value as string | number,
    }));
    return {
      type,
      title: def.label,
      columns: [
        { key: "metric", label: "Metric" },
        { key: "value", label: "Value" },
      ],
      rows,
      summary: { metrics: rows.length },
    };
  }

  if (type === "funnel") {
    const overall = await getOverallReport(accountId, range);
    return {
      type,
      title: def.label,
      columns: [
        { key: "stage", label: "Stage" },
        { key: "count", label: "Count" },
      ],
      rows: overall.funnel,
      summary: { stages: overall.funnel.length },
    };
  }

  if (type === "leads") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select name, mobile, email, status, score_label, score, source, intent,
              preferred_location, budget_max, consent,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') as created_at
       from leads where account_id=$1 ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "name", label: "Name" },
        { key: "mobile", label: "Mobile" },
        { key: "email", label: "Email" },
        { key: "status", label: "Status" },
        { key: "score_label", label: "Score" },
        { key: "score", label: "Points" },
        { key: "source", label: "Source" },
        { key: "intent", label: "Intent" },
        { key: "preferred_location", label: "Location" },
        { key: "budget_max", label: "Budget" },
        { key: "consent", label: "Consent" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "inventory") {
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select property_code, title, property_type, listing_type, category, locality, price,
              bhk, availability, source, featured, active,
              to_char(updated_at, 'YYYY-MM-DD') as updated_at
       from listings where account_id=$1
       order by featured desc, updated_at desc`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "property_code", label: "Code" },
        { key: "title", label: "Title" },
        { key: "property_type", label: "Type" },
        { key: "listing_type", label: "Listing" },
        { key: "category", label: "Category" },
        { key: "locality", label: "Locality" },
        { key: "price", label: "Price" },
        { key: "bhk", label: "BHK" },
        { key: "availability", label: "Availability" },
        { key: "source", label: "Source" },
        { key: "featured", label: "Featured" },
        { key: "active", label: "Active" },
        { key: "updated_at", label: "Updated" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "visits") {
    const params: unknown[] = [accountId];
    const dc = dateClause("v.scheduled_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select v.customer_name, v.customer_phone, l.title as listing,
              to_char(v.scheduled_at, 'YYYY-MM-DD HH24:MI') as scheduled_at,
              v.status, v.outcome, v.visitors_count, v.notes
       from visits v
       left join listings l on l.id = v.listing_id
       where v.account_id=$1 ${dc}
       order by v.scheduled_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "customer_name", label: "Customer" },
        { key: "customer_phone", label: "Phone" },
        { key: "listing", label: "Listing" },
        { key: "scheduled_at", label: "Scheduled" },
        { key: "status", label: "Status" },
        { key: "outcome", label: "Outcome" },
        { key: "visitors_count", label: "Visitors" },
        { key: "notes", label: "Notes" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "callbacks") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select customer_name, phone, query, status, notes,
              to_char(preferred_at, 'YYYY-MM-DD HH24:MI') as preferred_at,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') as created_at
       from callback_requests where account_id=$1 ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "customer_name", label: "Customer" },
        { key: "phone", label: "Phone" },
        { key: "preferred_at", label: "Preferred" },
        { key: "query", label: "Query" },
        { key: "status", label: "Status" },
        { key: "notes", label: "Notes" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "quotations") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select quotation_number, template_id, status, property_price, negotiated_price,
              brokerage, total, payment_terms,
              to_char(validity_date, 'YYYY-MM-DD') as validity_date,
              to_char(created_at, 'YYYY-MM-DD') as created_at
       from quotations where account_id=$1 ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "quotation_number", label: "Number" },
        { key: "template_id", label: "Template" },
        { key: "status", label: "Status" },
        { key: "property_price", label: "Property price" },
        { key: "negotiated_price", label: "Negotiated" },
        { key: "brokerage", label: "Brokerage %" },
        { key: "total", label: "Total" },
        { key: "payment_terms", label: "Payment terms" },
        { key: "validity_date", label: "Valid till" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: {
        rows: rows.length,
        total_value: rows.reduce((s, r) => s + Number(r.total || 0), 0),
      },
    };
  }

  if (type === "campaigns_attribution") {
    const params: unknown[] = [accountId];
    const dc = dateClause("c.created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select c.name, c.source, c.medium, c.campaign_key, c.spend_inr,
              (select count(*)::int from campaign_events e where e.campaign_id=c.id) as events,
              (select count(*)::int from leads ld where ld.campaign_id=c.id) as leads,
              case when (select count(*)::int from leads ld where ld.campaign_id=c.id) > 0
                then round(c.spend_inr / (select count(*)::int from leads ld where ld.campaign_id=c.id))
                else null end as cost_per_lead,
              to_char(c.created_at, 'YYYY-MM-DD') as created_at
       from marketing_campaigns c
       where c.account_id=$1 and coalesce(c.channel,'attribution')='attribution' ${dc}
       order by c.created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "name", label: "Campaign" },
        { key: "source", label: "Source" },
        { key: "medium", label: "Medium" },
        { key: "campaign_key", label: "Key" },
        { key: "spend_inr", label: "Spend" },
        { key: "events", label: "Events" },
        { key: "leads", label: "Leads" },
        { key: "cost_per_lead", label: "Cost / lead" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: {
        rows: rows.length,
        spend: rows.reduce((s, r) => s + Number(r.spend_inr || 0), 0),
      },
    };
  }

  if (type === "campaigns_messaging") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select name, channel, status, audience_source, audience_count, sent_count, failed_count,
              to_char(scheduled_at, 'YYYY-MM-DD HH24:MI') as scheduled_at,
              to_char(created_at, 'YYYY-MM-DD') as created_at
       from marketing_campaigns
       where account_id=$1 and coalesce(channel,'attribution') in ('whatsapp','email','sms') ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "name", label: "Campaign" },
        { key: "channel", label: "Channel" },
        { key: "status", label: "Status" },
        { key: "audience_source", label: "Audience" },
        { key: "audience_count", label: "Recipients" },
        { key: "sent_count", label: "Sent" },
        { key: "failed_count", label: "Failed" },
        { key: "scheduled_at", label: "Scheduled" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: {
        rows: rows.length,
        sent: rows.reduce((s, r) => s + Number(r.sent_count || 0), 0),
      },
    };
  }

  if (type === "campaign_audience") {
    const params: unknown[] = [accountId];
    const dc = dateClause("a.created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select c.name as campaign, c.channel, a.name, a.phone, a.email, a.status,
              a.skip_reason,
              to_char(a.sent_at, 'YYYY-MM-DD HH24:MI') as sent_at,
              to_char(a.created_at, 'YYYY-MM-DD') as created_at
       from campaign_audience a
       join marketing_campaigns c on c.id = a.campaign_id
       where a.account_id=$1 ${dc}
       order by a.created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "campaign", label: "Campaign" },
        { key: "channel", label: "Channel" },
        { key: "name", label: "Name" },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email" },
        { key: "status", label: "Status" },
        { key: "skip_reason", label: "Skip reason" },
        { key: "sent_at", label: "Sent at" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "website") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select event_type, path, source, campaign_key,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') as created_at
       from website_events where account_id=$1 ${dc}
       order by created_at desc
       limit 2000`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "event_type", label: "Event" },
        { key: "path", label: "Path" },
        { key: "source", label: "Source" },
        { key: "campaign_key", label: "Campaign key" },
        { key: "created_at", label: "When" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "qr") {
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select coalesce(q.kind,'property') as kind,
              coalesce(q.template_id,'classic') as template_id,
              l.title as listing, q.target_url, q.scan_count, q.enquiry_count,
              to_char(q.created_at, 'YYYY-MM-DD') as created_at
       from property_qr_codes q
       left join listings l on l.id = q.listing_id
       where q.account_id=$1
       order by q.scan_count desc`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "kind", label: "Kind" },
        { key: "template_id", label: "Template" },
        { key: "listing", label: "Listing" },
        { key: "target_url", label: "Target" },
        { key: "scan_count", label: "Scans" },
        { key: "enquiry_count", label: "Enquiries" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: {
        rows: rows.length,
        scans: rows.reduce((s, r) => s + Number(r.scan_count || 0), 0),
      },
    };
  }

  if (type === "whatsapp") {
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select customer_name, wa_id, status, unread_count,
              (select count(*)::int from conversation_messages m
               where m.conversation_id=c.id) as messages,
              to_char(coalesce(last_message_at, created_at), 'YYYY-MM-DD HH24:MI') as last_activity
       from conversations c
       where account_id=$1
       order by coalesce(last_message_at, created_at) desc`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "customer_name", label: "Customer" },
        { key: "wa_id", label: "WhatsApp ID" },
        { key: "status", label: "Status" },
        { key: "unread_count", label: "Unread" },
        { key: "messages", label: "Messages" },
        { key: "last_activity", label: "Last activity" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "automations") {
    const rules = await sql<Record<string, string | number | boolean | null>>(
      `select name, category, trigger_key, channel, enabled, wait_hours, template_name,
              (select count(*)::int from automation_execution_logs l where l.rule_id=r.id) as runs
       from automation_rules r
       where account_id=$1
       order by category nulls last, name`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "name", label: "Rule" },
        { key: "category", label: "Category" },
        { key: "trigger_key", label: "Trigger" },
        { key: "channel", label: "Channel" },
        { key: "enabled", label: "Enabled" },
        { key: "wait_hours", label: "Wait (h)" },
        { key: "template_name", label: "Template" },
        { key: "runs", label: "Runs" },
      ],
      rows: rules,
      summary: {
        rows: rules.length,
        enabled: rules.filter((r) => r.enabled).length,
      },
    };
  }

  if (type === "brochures") {
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select l.title as listing, b.public_token, b.download_count,
              to_char(b.generated_at, 'YYYY-MM-DD HH24:MI') as generated_at
       from brochures b
       left join listings l on l.id = b.listing_id
       where b.account_id=$1
       order by b.generated_at desc`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "listing", label: "Listing" },
        { key: "public_token", label: "Token" },
        { key: "download_count", label: "Downloads" },
        { key: "generated_at", label: "Generated" },
      ],
      rows,
      summary: {
        rows: rows.length,
        downloads: rows.reduce((s, r) => s + Number(r.download_count || 0), 0),
      },
    };
  }

  if (type === "comparisons") {
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select share_token,
              coalesce(cardinality(listing_ids), 0) as listing_count,
              to_char(created_at, 'YYYY-MM-DD') as created_at
       from property_comparisons
       where account_id=$1
       order by created_at desc`,
      [accountId],
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "share_token", label: "Share token" },
        { key: "listing_count", label: "Listings" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "portal_performance") {
    const { getPortalPerformanceComparison } = await import(
      "@/lib/integrations/portals/portal-analytics"
    );
    const rows = await getPortalPerformanceComparison(accountId, range);
    return {
      type,
      title: def.label,
      columns: [
        { key: "rank", label: "Rank" },
        { key: "portal_code", label: "Portal" },
        { key: "published_listings", label: "Published" },
        { key: "demo_listings", label: "Demo" },
        { key: "total_enquiries", label: "Enquiries" },
        { key: "unique_customers", label: "Unique customers" },
        { key: "qualified_leads", label: "Qualified" },
        { key: "site_visits", label: "Site visits" },
        { key: "converted_leads", label: "Converted" },
        { key: "conversion_rate", label: "Conversion %" },
        { key: "cost_per_lead", label: "Cost per lead" },
      ],
      rows: rows.map((r) => ({
        ...r,
        cost_per_lead: r.cost_per_lead ?? "",
      })),
      summary: { portals: rows.length },
    };
  }

  if (type === "portal_lead_source") {
    const { PORTAL_CODES } = await import("@/lib/integrations/portals/types");
    const params: unknown[] = [accountId, [...PORTAL_CODES]];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select name, mobile, email, source, status, score_label, external_lead_id,
              listing_id, assigned_to_user_id,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') as created_at
       from leads
       where account_id=$1 and source = any($2::text[]) ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "name", label: "Name" },
        { key: "mobile", label: "Mobile" },
        { key: "email", label: "Email" },
        { key: "source", label: "Portal" },
        { key: "status", label: "Status" },
        { key: "score_label", label: "Score" },
        { key: "external_lead_id", label: "External lead ID" },
        { key: "listing_id", label: "Listing ID" },
        { key: "assigned_to_user_id", label: "Assignee" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "portal_publication_history") {
    const params: unknown[] = [accountId];
    const dc = dateClause("updated_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select portal_code, status, external_listing_id, listing_id, last_error,
              to_char(published_at, 'YYYY-MM-DD HH24:MI') as published_at,
              to_char(updated_at, 'YYYY-MM-DD HH24:MI') as updated_at
       from portal_listings
       where account_id=$1 ${dc}
       order by updated_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "portal_code", label: "Portal" },
        { key: "status", label: "Status" },
        { key: "external_listing_id", label: "External listing ID" },
        { key: "listing_id", label: "Listing ID" },
        { key: "published_at", label: "Published at" },
        { key: "updated_at", label: "Updated" },
        { key: "last_error", label: "Last error" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  if (type === "portal_integration_errors") {
    const params: unknown[] = [accountId];
    const dc = dateClause("created_at", range, params);
    const rows = await sql<Record<string, string | number | boolean | null>>(
      `select portal_code, action, status, error_message,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') as created_at
       from portal_sync_logs
       where account_id=$1 and status='failed' ${dc}
       order by created_at desc`,
      params,
    );
    return {
      type,
      title: def.label,
      columns: [
        { key: "portal_code", label: "Portal" },
        { key: "action", label: "Action" },
        { key: "status", label: "Status" },
        { key: "error_message", label: "Error" },
        { key: "created_at", label: "Created" },
      ],
      rows,
      summary: { rows: rows.length },
    };
  }

  return {
    type,
    title: "Unknown report",
    columns: [{ key: "error", label: "Error" }],
    rows: [{ error: "Unsupported report type" }],
  };
}

export function isReportType(value: string): value is ReportType {
  return REPORT_CATALOG.some((r) => r.id === value);
}
