import { ensureSeeded, sql } from "@/lib/db";

export type FollowUpBucket =
  | "pending"
  | "overdue"
  | "todays_callbacks"
  | "hot_inactive"
  | "awaiting_customer"
  | "upcoming_visits"
  | "uncontacted";

export type FollowUpRecommendation = {
  lead_id: string;
  name: string | null;
  mobile: string;
  status: string;
  score: number | null;
  score_label: string | null;
  bucket: FollowUpBucket;
  priority: number;
  reason: string;
  next_follow_up_at: string | null;
  last_activity_at: string | null;
};

/**
 * Priority from real CRM signals only — not fabricated AI scores.
 * Uses stored lead.score when present; otherwise activity/recency heuristics.
 */
function computePriority(input: {
  score: number | null;
  score_label: string | null;
  bucket: FollowUpBucket;
  hoursOverdue: number;
  hoursSinceActivity: number | null;
}): number {
  let p = 0;
  if (input.score != null) p += Math.min(40, Math.max(0, input.score) * 0.4);
  if (input.score_label === "hot") p += 25;
  else if (input.score_label === "warm") p += 12;

  switch (input.bucket) {
    case "overdue":
      p += 30 + Math.min(20, input.hoursOverdue);
      break;
    case "todays_callbacks":
      p += 28;
      break;
    case "uncontacted":
      p += 26;
      break;
    case "hot_inactive":
      p += 24;
      break;
    case "awaiting_customer":
      p += 18;
      break;
    case "upcoming_visits":
      p += 22;
      break;
    case "pending":
      p += 15;
      break;
  }

  if (input.hoursSinceActivity != null && input.hoursSinceActivity > 48) {
    p += Math.min(15, (input.hoursSinceActivity - 48) / 8);
  }

  return Math.round(Math.min(100, p));
}

export async function getFollowUpRecommendations(accountId: string) {
  await ensureSeeded();
  const now = Date.now();

  const leads = await sql<{
    id: string;
    name: string | null;
    mobile: string;
    status: string;
    score: number | null;
    score_label: string | null;
    follow_up_at: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `select id, name, mobile, status, score, score_label, follow_up_at,
            created_at, updated_at
     from leads
     where account_id=$1
       and status not in ('converted','lost','opted_out')
     order by updated_at desc
     limit 400`,
    [accountId],
  );

  const callbacks = await sql<{
    id: string;
    lead_id: string | null;
    preferred_at: string | null;
    status: string;
  }>(
    `select id, lead_id, preferred_at, status from callback_requests
     where account_id=$1 and status in ('pending','rescheduled')
       and preferred_at::date = current_date`,
    [accountId],
  );

  const visits = await sql<{
    id: string;
    lead_id: string | null;
    customer_name: string;
    scheduled_at: string;
    status: string;
  }>(
    `select id, lead_id, customer_name, scheduled_at, status from visits
     where account_id=$1 and status='scheduled'
       and scheduled_at > now() and scheduled_at < now() + interval '48 hours'`,
    [accountId],
  );

  const activities = await sql<{ lead_id: string; last_at: string }>(
    `select lead_id, max(created_at)::text as last_at
     from lead_activities where account_id=$1
     group by lead_id`,
    [accountId],
  );
  const lastAct = new Map(activities.map((a) => [a.lead_id, a.last_at]));

  const recommendations: FollowUpRecommendation[] = [];
  const seen = new Set<string>();

  function push(
    lead: (typeof leads)[0],
    bucket: FollowUpBucket,
    reason: string,
    hoursOverdue = 0,
  ) {
    if (seen.has(`${lead.id}:${bucket}`)) return;
    seen.add(`${lead.id}:${bucket}`);
    const last = lastAct.get(lead.id) || null;
    const hoursSince = last
      ? (now - new Date(last).getTime()) / 3_600_000
      : (now - new Date(lead.created_at).getTime()) / 3_600_000;
    recommendations.push({
      lead_id: lead.id,
      name: lead.name,
      mobile: lead.mobile,
      status: lead.status,
      score: lead.score,
      score_label: lead.score_label,
      bucket,
      priority: computePriority({
        score: lead.score,
        score_label: lead.score_label,
        bucket,
        hoursOverdue,
        hoursSinceActivity: hoursSince,
      }),
      reason,
      next_follow_up_at: lead.follow_up_at,
      last_activity_at: last || null,
    });
  }

  for (const lead of leads) {
    if (lead.follow_up_at) {
      const due = new Date(lead.follow_up_at).getTime();
      if (due < now) {
        push(
          lead,
          "overdue",
          `Follow-up overdue by ${Math.round((now - due) / 3_600_000)}h`,
          (now - due) / 3_600_000,
        );
      } else if (due - now < 24 * 3_600_000) {
        push(lead, "pending", "Follow-up due within 24h");
      }
    }

    if (lead.status === "new" || !lastAct.has(lead.id)) {
      if (lead.status === "new") {
        push(lead, "uncontacted", "Enquiry not yet contacted");
      }
    }

    if (lead.score_label === "hot") {
      const lastHot = lastAct.get(lead.id);
      if (!lastHot || now - new Date(lastHot).getTime() > 24 * 3_600_000) {
        push(lead, "hot_inactive", "Hot lead with no recent contact activity");
      }
    }

    if (lead.status === "awaiting_reply" || lead.status === "contacted") {
      const last = lastAct.get(lead.id);
      if (last && now - new Date(last).getTime() > 12 * 3_600_000) {
        push(lead, "awaiting_customer", "Awaiting customer response");
      }
    }
  }

  for (const cb of callbacks) {
    if (!cb.lead_id) continue;
    const lead = leads.find((l) => l.id === cb.lead_id);
    if (!lead) continue;
    push(lead, "todays_callbacks", "Callback scheduled for today");
  }

  for (const v of visits) {
    if (v.lead_id) {
      const lead = leads.find((l) => l.id === v.lead_id);
      if (lead) {
        push(
          lead,
          "upcoming_visits",
          `Site visit at ${new Date(v.scheduled_at).toLocaleString()}`,
        );
        continue;
      }
    }
    recommendations.push({
      lead_id: v.lead_id || v.id,
      name: v.customer_name,
      mobile: "",
      status: "visit",
      score: null,
      score_label: null,
      bucket: "upcoming_visits",
      priority: 22,
      reason: `Upcoming visit ${new Date(v.scheduled_at).toLocaleString()}`,
      next_follow_up_at: v.scheduled_at,
      last_activity_at: null,
    });
  }

  recommendations.sort((a, b) => b.priority - a.priority);
  return recommendations;
}

export function groupFollowUps(items: FollowUpRecommendation[]) {
  const groups: Record<FollowUpBucket, FollowUpRecommendation[]> = {
    overdue: [],
    todays_callbacks: [],
    uncontacted: [],
    hot_inactive: [],
    awaiting_customer: [],
    upcoming_visits: [],
    pending: [],
  };
  for (const item of items) {
    groups[item.bucket].push(item);
  }
  return groups;
}
