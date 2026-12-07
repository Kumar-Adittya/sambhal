import { sql, sqlOne } from "@/lib/db";

/** Dealers operate in India; naive form times (datetime-local) are read as IST. */
export const DEALER_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

/**
 * Parse a visit time from a form/API body into an ISO instant.
 * - ISO strings with an offset or `Z` are kept as the instant they describe.
 * - Naive `YYYY-MM-DDTHH:mm[:ss]` values (datetime-local) are treated as IST,
 *   so the stored instant matches the slot the customer or agent picked.
 * Returns null when missing or unparseable.
 */
export function parseVisitTime(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const naive = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s);
  const d = new Date(naive ? `${s.replace(" ", "T")}${IST_OFFSET}` : s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Create the visit for a lead, or move the lead's existing open visit to the new
 * time. Never crosses tenants: lead, listing and agent are all checked against
 * `accountId`. Returns the visit id and whether it was newly created.
 */
export async function scheduleLeadVisit(input: {
  accountId: string;
  leadId: string;
  scheduledAt: string;
  listingId?: string | null;
  agentId?: string | null;
  notes?: string | null;
  visitorsCount?: number | null;
  /** Public enquiries always create a fresh visit (one booking = one visit). */
  alwaysCreate?: boolean;
}): Promise<{ id: string; created: boolean } | null> {
  const lead = await sqlOne<{
    id: string;
    name: string;
    mobile: string;
    listing_id: string | null;
    assigned_to_user_id: string | null;
  }>(
    `select id, name, mobile, listing_id, assigned_to_user_id
     from leads where account_id=$1 and id=$2`,
    [input.accountId, input.leadId],
  );
  if (!lead) return null;

  const listingCandidate = input.listingId ?? lead.listing_id ?? null;
  const listing = listingCandidate
    ? await sqlOne<{ id: string }>(`select id from listings where id=$1 and account_id=$2`, [
        listingCandidate,
        input.accountId,
      ])
    : null;

  const agentCandidate = input.agentId ?? lead.assigned_to_user_id ?? null;
  const agent = agentCandidate
    ? await sqlOne<{ id: string }>(
        `select id from portal_users where id=$1 and account_id=$2 and active=true`,
        [agentCandidate, input.accountId],
      )
    : null;

  if (!input.alwaysCreate) {
    const open = await sqlOne<{ id: string }>(
      `select id from visits
       where account_id=$1 and lead_id=$2 and status='scheduled'
       order by scheduled_at desc limit 1`,
      [input.accountId, lead.id],
    );
    if (open) {
      await sql(
        `update visits set
          scheduled_at=$3,
          listing_id=coalesce($4, listing_id),
          assigned_agent_id=coalesce($5, assigned_agent_id),
          notes=coalesce($6, notes),
          reminder_sent_at=null,
          updated_at=now()
         where account_id=$1 and id=$2`,
        [
          input.accountId,
          open.id,
          input.scheduledAt,
          listing?.id ?? null,
          agent?.id ?? null,
          input.notes ?? null,
        ],
      );
      return { id: open.id, created: false };
    }
  }

  const visit = await sqlOne<{ id: string }>(
    `insert into visits (
      account_id, listing_id, lead_id, customer_name, customer_phone,
      scheduled_at, status, notes, visitors_count, assigned_agent_id
    ) values ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8,$9)
    returning id`,
    [
      input.accountId,
      listing?.id ?? null,
      lead.id,
      lead.name,
      lead.mobile,
      input.scheduledAt,
      input.notes ?? null,
      input.visitorsCount && input.visitorsCount > 0 ? Math.floor(input.visitorsCount) : 1,
      agent?.id ?? null,
    ],
  );
  return visit ? { id: visit.id, created: true } : null;
}
