import { ensureSeeded, sql } from "@/lib/db";
import { CLOSED_STATUSES, LOST_STATUSES } from "@/lib/crm/lead-statuses";

/** How the Leads › Insights matrix groups leads. */
export const LEAD_BREAKDOWNS = ["agent", "property", "portal"] as const;
export type LeadBreakdown = (typeof LEAD_BREAKDOWNS)[number];

export type LeadBreakdownRow = {
  /** Agent id, listing id or source code; null = not assigned / no property. */
  key: string | null;
  /** Agent name, property title or source code. */
  label: string | null;
  /** Property code (By property only). */
  code: string | null;
  total: number;
  open: number;
  overdue: number;
  visits: number;
  converted: number;
  lost: number;
  /** converted ÷ total, %; null when there are no leads. */
  conversion_rate: number | null;
};

const GROUPS: Record<LeadBreakdown, { key: string; label: string; code: string; join: string }> = {
  agent: {
    key: "l.assigned_to_user_id::text",
    label: "u.name",
    code: "null::text",
    join: "left join portal_users u on u.id = l.assigned_to_user_id",
  },
  property: {
    key: "l.listing_id::text",
    label: "li.title",
    code: "li.property_code",
    join: "left join listings li on li.id = l.listing_id and li.account_id = l.account_id",
  },
  portal: {
    key: "nullif(l.source, '')",
    label: "nullif(l.source, '')",
    code: "null::text",
    join: "",
  },
};

/**
 * Read-only lead distribution for the Leads › Insights tab. Counts current
 * (not archived) leads only, the same set the Leads list shows, so every
 * number matches the list you land on when you click it. Definitions:
 *  total     = current leads in the group
 *  open      = not Converted / Lost / Not Interested / Opted out
 *  overdue   = open with a follow-up time already passed
 *  visits    = leads with at least one site visit that is not cancelled
 *  converted = stage Converted
 *  lost      = stage Lost or Not Interested
 */
export async function getLeadBreakdown(
  accountId: string,
  by: LeadBreakdown,
): Promise<LeadBreakdownRow[]> {
  await ensureSeeded();
  const g = GROUPS[by];
  const rows = await sql<Omit<LeadBreakdownRow, "conversion_rate">>(
    `select ${g.key} as key, ${g.label} as label, ${g.code} as code,
            count(*)::int as total,
            count(*) filter (where not (l.status = any($2::text[])))::int as open,
            count(*) filter (where not (l.status = any($2::text[]))
                               and l.follow_up_at is not null and l.follow_up_at < now())::int as overdue,
            count(*) filter (where exists (
              select 1 from visits v
              where v.account_id = l.account_id and v.lead_id = l.id and v.status <> 'cancelled'
            ))::int as visits,
            count(*) filter (where l.status = 'converted')::int as converted,
            count(*) filter (where l.status = any($3::text[]))::int as lost
     from leads l
     ${g.join}
     where l.account_id = $1 and l.archived_at is null
     group by 1, 2, 3
     order by (${g.key} is null) asc, count(*) desc, 2 asc`,
    [accountId, [...CLOSED_STATUSES], [...LOST_STATUSES]],
  );
  return rows.map((r) => ({
    ...r,
    conversion_rate: r.total ? Math.round((r.converted / r.total) * 1000) / 10 : null,
  }));
}
