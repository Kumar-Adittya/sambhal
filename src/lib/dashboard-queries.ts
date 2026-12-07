/**
 * Read-only queries behind the portal dashboard activity overview.
 * SELECT only: no writes, no schema changes. Days are bucketed in dealer time (Asia/Kolkata).
 */
import { ensureSeeded, sql } from "./db";

export type ActivityDay = {
  day: string; // YYYY-MM-DD (IST)
  enquiries: number;
  followups: number;
  visits: number;
  deals: number;
};

/** Activity types that mean the dealer reached out to or logged work on a lead. Inbound messages are excluded. */
const FOLLOW_UP_ACTIVITY_TYPES = ["call", "voice_call", "contact", "outbound", "whatsapp", "note"];

/**
 * Daily activity between two IST dates (inclusive):
 * - enquiries: leads created
 * - followups: outreach activities logged (calls, WhatsApp, notes). Several per lead count separately.
 * - visits: property visits booked (by booking date), excluding cancelled ones
 * - deals: leads now marked Converted, dated by their last status change to Converted
 *   (falls back to the lead's last update for older rows that have no status-change entry)
 */
export async function getDashboardActivity(accountId: string, from: string, to: string): Promise<ActivityDay[]> {
  await ensureSeeded();
  const day = (col: string) => `to_char((${col} at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')`;
  const inRange = (col: string) => `(${col} at time zone 'Asia/Kolkata')::date between $2::date and $3::date`;
  const [enquiries, followups, visits, deals] = await Promise.all([
    sql<{ day: string; count: number }>(
      `select ${day("created_at")} as day, count(*)::int as count
       from leads where account_id=$1 and ${inRange("created_at")}
       group by 1`,
      [accountId, from, to],
    ),
    sql<{ day: string; count: number }>(
      `select ${day("created_at")} as day, count(*)::int as count
       from lead_activities
       where account_id=$1 and activity_type = any($4::text[]) and ${inRange("created_at")}
       group by 1`,
      [accountId, from, to, FOLLOW_UP_ACTIVITY_TYPES],
    ),
    sql<{ day: string; count: number }>(
      `select ${day("created_at")} as day, count(*)::int as count
       from visits
       where account_id=$1 and status <> 'cancelled' and ${inRange("created_at")}
       group by 1`,
      [accountId, from, to],
    ),
    sql<{ day: string; count: number }>(
      `select ${day("closed_at")} as day, count(*)::int as count
       from (
         select coalesce(
           (select max(a.created_at) from lead_activities a
             where a.account_id=l.account_id and a.lead_id=l.id
               and a.activity_type='status_change' and a.body ilike '%to converted'),
           l.updated_at
         ) as closed_at
         from leads l
         where l.account_id=$1 and l.status='converted'
       ) d
       where ${inRange("closed_at")}
       group by 1`,
      [accountId, from, to],
    ),
  ]);

  const days = new Map<string, ActivityDay>();
  const at = (key: string) => {
    let row = days.get(key);
    if (!row) {
      row = { day: key, enquiries: 0, followups: 0, visits: 0, deals: 0 };
      days.set(key, row);
    }
    return row;
  };
  for (const r of enquiries) at(r.day).enquiries = Number(r.count);
  for (const r of followups) at(r.day).followups = Number(r.count);
  for (const r of visits) at(r.day).visits = Number(r.count);
  for (const r of deals) at(r.day).deals = Number(r.count);
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}
