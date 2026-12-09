import { ensureSeeded, sql } from "@/lib/db";
import {
  buildFollowUpQueue,
  CLOSED_LEAD_STATUSES,
  CONTACT_ACTIVITY_TYPES,
  UPCOMING_DAYS,
  type QueueCallback,
  type QueueItem,
  type QueueLead,
  type QueueVisit,
} from "./followup-queue";

export type { QueueItem } from "./followup-queue";

/**
 * Load everything the Smart follow-ups queue needs for one account. Read-only.
 * Archived and closed leads are left out; callbacks and visits are only the
 * open ones (pending/rescheduled callbacks, scheduled visits).
 */
export async function getFollowUpQueue(accountId: string, now = new Date()): Promise<QueueItem[]> {
  await ensureSeeded();

  const [leads, callbacks, visits] = await Promise.all([
    sql<QueueLead>(
      `with contact as (
         select a.lead_id,
                max(a.created_at) as last_at,
                max(a.created_at) filter (where a.created_at > l.created_at) as after_capture_at
         from lead_activities a
         join leads l on l.id = a.lead_id and l.account_id = a.account_id
         where a.account_id = $1 and a.activity_type = any($3::text[])
         group by a.lead_id
       ),
       reminder as (
         select lead_id, max(created_at) as set_at
         from lead_activities
         where account_id = $1 and activity_type = 'follow_up' and meta ? 'follow_up_at'
         group by lead_id
       )
       select l.id, l.name, l.mobile, l.whatsapp_number, l.status, l.source, l.intent,
              l.interested_type, l.preferred_location, l.budget_min, l.budget_max,
              l.follow_up_at::text as follow_up_at, l.created_at::text as created_at,
              l.assigned_to_user_id, u.name as agent_name,
              l.listing_id, li.title as listing_title, li.property_code, li.locality as listing_locality,
              p.name as project_name,
              c.last_at::text as last_contact_at,
              c.after_capture_at::text as last_contact_after_capture_at,
              r.set_at::text as reminder_set_at
       from leads l
       left join portal_users u on u.id = l.assigned_to_user_id
       left join listings li on li.id = l.listing_id and li.account_id = l.account_id
       left join projects p on p.id = l.project_id and p.account_id = l.account_id
       left join contact c on c.lead_id = l.id
       left join reminder r on r.lead_id = l.id
       where l.account_id = $1
         and l.archived_at is null
         and not (l.status = any($2::text[]))
       order by l.updated_at desc
       limit 1000`,
      [accountId, [...CLOSED_LEAD_STATUSES], [...CONTACT_ACTIVITY_TYPES]],
    ),
    sql<QueueCallback>(
      `select id, lead_id, customer_name, phone, preferred_at::text as preferred_at, query,
              created_at::text as created_at
       from callback_requests
       where account_id = $1 and status in ('pending','rescheduled')
         and (preferred_at is null or preferred_at < now() + ($2 || ' days')::interval + interval '1 day')`,
      [accountId, String(UPCOMING_DAYS)],
    ),
    sql<QueueVisit>(
      `select v.id, v.lead_id, v.customer_name, v.customer_phone, v.scheduled_at::text as scheduled_at,
              v.listing_id, li.title as listing_title, li.property_code, li.locality as listing_locality,
              v.assigned_agent_id as agent_id, u.name as agent_name
       from visits v
       left join listings li on li.id = v.listing_id and li.account_id = v.account_id
       left join portal_users u on u.id = v.assigned_agent_id
       where v.account_id = $1 and v.status = 'scheduled'
         and v.scheduled_at > now() - interval '7 days'
         and v.scheduled_at < now() + ($2 || ' days')::interval + interval '1 day'`,
      [accountId, String(UPCOMING_DAYS)],
    ),
  ]);

  return buildFollowUpQueue({ leads, callbacks, visits, now });
}

/**
 * Flat, backwards-compatible view of the queue (one row per item).
 * Kept for existing callers/tests; the page uses getFollowUpQueue.
 */
export async function getFollowUpRecommendations(accountId: string) {
  const items = await getFollowUpQueue(accountId);
  return items.map((it) => ({
    lead_id: it.lead_id ?? it.primary.ref_id ?? it.key,
    name: it.name,
    mobile: it.phone ?? "",
    status: it.lead_id ? (it.status ?? "") : "visit",
    group: it.group,
    reason: it.primary.reason,
    due_at: it.primary.due_at,
    last_activity_at: it.last_contact_at,
  }));
}
