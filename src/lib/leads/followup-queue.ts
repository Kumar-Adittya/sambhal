/**
 * Smart follow-ups: the agent's action queue.
 *
 * Built only from real CRM records (lead reminders, callback requests, site visits,
 * lead status and logged contact). No scores. Every item carries the plain-language
 * reason it is in the queue, and each lead appears once: tasks that the same call
 * would settle (callback + reminder + "gone quiet") collapse into one line, while
 * separately actionable work (a site visit to confirm) is listed under the lead.
 *
 * `buildFollowUpQueue` is pure so the rules are unit-testable without a database.
 */

export type QueueGroup = "now" | "today" | "upcoming";

export type QueueTaskKind =
  | "callback" // customer asked for a call back
  | "follow_up" // reminder set on the lead
  | "new_enquiry" // new lead nobody has contacted
  | "gone_quiet" // interested / follow-up-required lead with no recent contact
  | "awaiting_reply" // contacted, nothing logged since
  | "visit_confirm" // site visit coming up
  | "visit_result"; // site visit time has passed, result not recorded

export type QueueTask = {
  kind: QueueTaskKind;
  group: QueueGroup;
  /** callback_requests.id or visits.id when the task is a record of its own. */
  ref_id: string | null;
  due_at: string | null;
  /** Plain-language reason, e.g. "Callback overdue by 2 hours". */
  reason: string;
  /** Optional detail line (customer's callback note, visit property). */
  detail: string | null;
};

export type QueueItem = {
  key: string;
  lead_id: string | null;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  status: string | null;
  source: string | null;
  agent_id: string | null;
  agent_name: string | null;
  property: { id: string; code: string | null; title: string; locality: string | null } | null;
  /** "Buy · 3 BHK · Sector 65 · ₹1.7–1.9 Cr", only from fields the lead actually has. */
  requirement: string | null;
  created_at: string | null;
  last_contact_at: string | null;
  group: QueueGroup;
  /** The task that decides where the item sits. */
  primary: QueueTask;
  /** Contact tasks settled by the same call as `primary` (shown as "also covers"). */
  covers: QueueTask[];
  /** Other tasks on this lead that need their own action (e.g. a visit to confirm). */
  also: QueueTask[];
};

export type QueueLead = {
  id: string;
  name: string | null;
  mobile: string;
  whatsapp_number: string | null;
  status: string;
  source: string | null;
  intent: string | null;
  interested_type: string | null;
  preferred_location: string | null;
  budget_min: number | string | null;
  budget_max: number | string | null;
  follow_up_at: string | null;
  created_at: string;
  assigned_to_user_id: string | null;
  agent_name: string | null;
  listing_id: string | null;
  listing_title: string | null;
  property_code: string | null;
  listing_locality: string | null;
  project_name: string | null;
  /** Latest contact activity (call, WhatsApp, note …). */
  last_contact_at: string | null;
  /** Latest contact activity logged after the lead was created (ignores auto notes at capture). */
  last_contact_after_capture_at: string | null;
  /** When the current reminder was set (latest follow_up activity carrying follow_up_at). */
  reminder_set_at: string | null;
};

export type QueueCallback = {
  id: string;
  lead_id: string | null;
  customer_name: string;
  phone: string;
  preferred_at: string | null;
  query: string | null;
  created_at: string;
};

export type QueueVisit = {
  id: string;
  lead_id: string | null;
  customer_name: string;
  customer_phone: string;
  scheduled_at: string;
  listing_id: string | null;
  listing_title: string | null;
  property_code: string | null;
  listing_locality: string | null;
  agent_id: string | null;
  agent_name: string | null;
};

export type QueueInput = {
  leads: QueueLead[];
  callbacks: QueueCallback[];
  visits: QueueVisit[];
  now: Date;
};

/** Activity types that mean someone actually talked to / messaged the customer. */
export const CONTACT_ACTIVITY_TYPES = [
  "call",
  "voice_call",
  "contact",
  "inbound",
  "outbound",
  "whatsapp",
  "whatsapp_message",
  "note",
] as const;

/** Lead statuses that are finished and never belong in the queue. */
export const CLOSED_LEAD_STATUSES = ["converted", "lost", "opted_out", "not_interested"] as const;

export const UPCOMING_DAYS = 3;
const GONE_QUIET_HOURS = 24;
const AWAITING_REPLY_HOURS = 12;
/** Notes written automatically at capture time are not contact. */
const CAPTURE_GRACE_MS = 2 * 60_000;
const HOUR = 3_600_000;
/** Contact logged this close to a visit counts as having confirmed it. */
const VISIT_CONFIRM_WINDOW_HOURS = 36;

const TZ = "Asia/Kolkata";

/** yyyy-mm-dd of an instant, in India time. */
export function istDay(d: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function dayDiff(a: Date, b: Date) {
  const da = Date.parse(`${istDay(a)}T00:00:00Z`);
  const db = Date.parse(`${istDay(b)}T00:00:00Z`);
  return Math.round((da - db) / (24 * HOUR));
}

/** "10:30 AM" in India time. */
export function istTime(d: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .replace(/\s?(am|pm)$/i, (m) => m.toUpperCase());
}

/** "today 4:00 PM", "tomorrow 11:00 AM", "Fri 12 Dec, 4:00 PM" (India time). */
export function istWhen(d: Date, now: Date) {
  const diff = dayDiff(d, now);
  if (diff === 0) return `today ${istTime(d)}`;
  if (diff === 1) return `tomorrow ${istTime(d)}`;
  if (diff === -1) return `yesterday ${istTime(d)}`;
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  return `${day}, ${istTime(d)}`;
}

/** "35 min", "2 hours", "3 days". */
export function humanDuration(ms: number) {
  const mins = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function crore(v: number) {
  if (v >= 1e7) return `${+(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${+(v / 1e5).toFixed(1)} L`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(Math.round(v));
}

/** Requirement line built only from what the lead record holds. */
export function requirementLine(lead: QueueLead) {
  const parts: string[] = [];
  if (lead.intent) parts.push(lead.intent.charAt(0).toUpperCase() + lead.intent.slice(1));
  if (lead.interested_type) parts.push(lead.interested_type.replaceAll("_", " "));
  if (lead.preferred_location) parts.push(lead.preferred_location);
  const min = Number(lead.budget_min || 0);
  const max = Number(lead.budget_max || 0);
  if (min > 0 && max > 0) parts.push(`₹${crore(min)}–${crore(max)}`);
  else if (max > 0) parts.push(`up to ₹${crore(max)}`);
  else if (min > 0) parts.push(`from ₹${crore(min)}`);
  return parts.length ? parts.join(" · ") : null;
}

/** Which group a timestamp belongs to relative to now. Past = now. */
function groupForDue(due: Date, now: Date): QueueGroup | null {
  if (due.getTime() <= now.getTime()) return "now";
  const diff = dayDiff(due, now);
  if (diff === 0) return "today";
  if (diff <= UPCOMING_DAYS) return "upcoming";
  return null;
}

const GROUP_RANK: Record<QueueGroup, number> = { now: 0, today: 1, upcoming: 2 };

/** Within a group, contact work is ordered by how pressing the kind is. */
const KIND_RANK: Record<QueueTaskKind, number> = {
  callback: 0,
  follow_up: 1,
  visit_result: 2,
  new_enquiry: 3,
  visit_confirm: 4,
  gone_quiet: 5,
  awaiting_reply: 6,
};

const CONTACT_KINDS = new Set<QueueTaskKind>([
  "callback",
  "follow_up",
  "new_enquiry",
  "gone_quiet",
  "awaiting_reply",
]);

export function isContactTask(t: QueueTask) {
  return CONTACT_KINDS.has(t.kind);
}

function compareTasks(a: QueueTask, b: QueueTask) {
  const g = GROUP_RANK[a.group] - GROUP_RANK[b.group];
  if (g) return g;
  // Later today / coming days: whatever happens first leads (e.g. the 11 AM visit
  // before the 1 PM reminder). Overdue work keeps the kind order below.
  if (a.group !== "now" && a.due_at && b.due_at) {
    const d = Date.parse(a.due_at) - Date.parse(b.due_at);
    if (d) return d;
  }
  const k = KIND_RANK[a.kind] - KIND_RANK[b.kind];
  if (k) return k;
  return (a.due_at ? Date.parse(a.due_at) : 0) - (b.due_at ? Date.parse(b.due_at) : 0);
}

/** Sort key inside a group: the earliest due time first (most overdue first in "now"). */
function sortTime(item: QueueItem) {
  const t = item.primary.due_at ?? item.created_at;
  return t ? Date.parse(t) : 0;
}

const STATUS_WORDS: Record<string, string> = {
  interested: "Interested",
  follow_up_required: "Marked Follow-up Required",
  qualified: "Interested",
  negotiation: "In negotiation",
  quotation_sent: "Quotation sent",
};

function leadTasks(lead: QueueLead, now: Date): QueueTask[] {
  const tasks: QueueTask[] = [];
  const nowMs = now.getTime();
  const lastContact = lead.last_contact_at ? Date.parse(lead.last_contact_at) : null;
  const futureReminder =
    lead.follow_up_at != null && Date.parse(lead.follow_up_at) > nowMs;

  // 1. Reminder set on the lead. It is settled once contact is logged after it was
  //    set (or, when we can't tell when it was set, after it fell due).
  if (lead.follow_up_at) {
    const due = new Date(lead.follow_up_at);
    const settledAfter = lead.reminder_set_at ? Date.parse(lead.reminder_set_at) : due.getTime();
    const settled = lastContact != null && lastContact > settledAfter;
    const group = settled ? null : groupForDue(due, now);
    if (group) {
      tasks.push({
        kind: "follow_up",
        group,
        ref_id: null,
        due_at: lead.follow_up_at,
        reason:
          group === "now"
            ? `Follow-up overdue by ${humanDuration(nowMs - due.getTime())}`
            : `Follow-up due ${istWhen(due, now)}`,
        detail: null,
      });
    }
  }

  // 2. New enquiry nobody has contacted yet.
  if (lead.status === "new") {
    const created = Date.parse(lead.created_at);
    const contacted =
      lead.last_contact_after_capture_at != null &&
      Date.parse(lead.last_contact_after_capture_at) > created + CAPTURE_GRACE_MS;
    if (!contacted) {
      tasks.push({
        kind: "new_enquiry",
        group: "now",
        ref_id: null,
        due_at: lead.created_at,
        reason: `New enquiry, not contacted for ${humanDuration(nowMs - created)}`,
        detail: null,
      });
    }
  }

  // 3. Warm lead gone quiet (no future reminder planned).
  if (STATUS_WORDS[lead.status] && !futureReminder) {
    const since = lastContact ?? Date.parse(lead.created_at);
    if (nowMs - since > GONE_QUIET_HOURS * HOUR) {
      tasks.push({
        kind: "gone_quiet",
        group: "today",
        ref_id: null,
        due_at: null,
        reason: `${STATUS_WORDS[lead.status]}, no contact for ${humanDuration(nowMs - since)}`,
        detail: null,
      });
    }
  }

  // 4. Contacted, nothing heard or logged since (no future reminder planned).
  if (lead.status === "contacted" && !futureReminder && lastContact != null) {
    if (nowMs - lastContact > AWAITING_REPLY_HOURS * HOUR) {
      tasks.push({
        kind: "awaiting_reply",
        group: "today",
        ref_id: null,
        due_at: null,
        reason: `Contacted, no update for ${humanDuration(nowMs - lastContact)}`,
        detail: null,
      });
    }
  }

  return tasks;
}

function callbackTask(cb: QueueCallback, now: Date): QueueTask | null {
  const detail = cb.query?.trim() || null;
  if (!cb.preferred_at) {
    return {
      kind: "callback",
      group: "now",
      ref_id: cb.id,
      due_at: cb.created_at,
      reason: `Asked for a call back ${humanDuration(now.getTime() - Date.parse(cb.created_at))} ago`,
      detail,
    };
  }
  const due = new Date(cb.preferred_at);
  const group = groupForDue(due, now);
  if (!group) return null;
  return {
    kind: "callback",
    group,
    ref_id: cb.id,
    due_at: cb.preferred_at,
    reason:
      group === "now"
        ? `Callback overdue by ${humanDuration(now.getTime() - due.getTime())}`
        : `Callback requested for ${istWhen(due, now)}`,
    detail,
  };
}

function visitProperty(v: QueueVisit) {
  if (!v.listing_title) return null;
  return [v.property_code, v.listing_title].filter(Boolean).join(" · ");
}

function visitTask(v: QueueVisit, now: Date): QueueTask | null {
  const at = new Date(v.scheduled_at);
  if (at.getTime() <= now.getTime()) {
    return {
      kind: "visit_result",
      group: "now",
      ref_id: v.id,
      due_at: v.scheduled_at,
      reason: `Site visit was ${istWhen(at, now)}, result not recorded`,
      detail: visitProperty(v),
    };
  }
  const group = groupForDue(at, now);
  if (!group) return null;
  return {
    kind: "visit_confirm",
    group,
    ref_id: v.id,
    due_at: v.scheduled_at,
    reason: `Site visit ${istWhen(at, now)}, confirm with customer`,
    detail: visitProperty(v),
  };
}

function assemble(base: Omit<QueueItem, "group" | "primary" | "covers" | "also">, tasks: QueueTask[]) {
  if (!tasks.length) return null;
  const sorted = [...tasks].sort(compareTasks);
  const primary = sorted[0];
  const covers: QueueTask[] = [];
  const also: QueueTask[] = [];
  let contactSeen = isContactTask(primary);
  for (const t of sorted.slice(1)) {
    if (isContactTask(t)) {
      // One call settles every contact task: fold extra ones into the first.
      if (contactSeen) covers.push(t);
      else {
        also.push(t);
        contactSeen = true;
      }
    } else {
      also.push(t);
    }
  }
  return { ...base, group: primary.group, primary, covers, also } satisfies QueueItem;
}

/** Pure queue builder: one item per lead (or per orphan callback/visit). */
export function buildFollowUpQueue({ leads, callbacks, visits, now }: QueueInput): QueueItem[] {
  const byLead = new Map<string, QueueTask[]>();
  const add = (leadId: string, t: QueueTask | null) => {
    if (!t) return;
    const list = byLead.get(leadId) ?? [];
    list.push(t);
    byLead.set(leadId, list);
  };
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const items: QueueItem[] = [];

  for (const lead of leads) {
    for (const t of leadTasks(lead, now)) add(lead.id, t);
  }

  for (const cb of callbacks) {
    const t = callbackTask(cb, now);
    if (!t) continue;
    if (cb.lead_id && leadById.has(cb.lead_id)) {
      add(cb.lead_id, t);
    } else if (!cb.lead_id) {
      const it = assemble(
        {
          key: `callback:${cb.id}`,
          lead_id: null,
          name: cb.customer_name,
          phone: cb.phone,
          whatsapp: null,
          status: null,
          source: null,
          agent_id: null,
          agent_name: null,
          property: null,
          requirement: null,
          created_at: cb.created_at,
          last_contact_at: null,
        },
        [t],
      );
      if (it) items.push(it);
    }
    // A callback linked to a closed/archived lead is not queue work.
  }

  for (const v of visits) {
    const t = visitTask(v, now);
    if (!t) continue;
    const vLead = v.lead_id ? leadById.get(v.lead_id) : undefined;
    // Talking to the customer in the run-up to the visit counts as confirming it.
    if (
      t.kind === "visit_confirm" &&
      vLead?.last_contact_at &&
      Date.parse(vLead.last_contact_at) >= Date.parse(v.scheduled_at) - VISIT_CONFIRM_WINDOW_HOURS * HOUR
    ) {
      continue;
    }
    if (v.lead_id && leadById.has(v.lead_id)) {
      add(v.lead_id, t);
    } else if (!v.lead_id) {
      const it = assemble(
        {
          key: `visit:${v.id}`,
          lead_id: null,
          name: v.customer_name,
          phone: v.customer_phone,
          whatsapp: null,
          status: null,
          source: null,
          agent_id: v.agent_id,
          agent_name: v.agent_name,
          property: v.listing_id && v.listing_title
            ? { id: v.listing_id, code: v.property_code, title: v.listing_title, locality: v.listing_locality }
            : null,
          requirement: null,
          created_at: null,
          last_contact_at: null,
        },
        [t],
      );
      if (it) items.push(it);
    }
  }

  for (const [leadId, tasks] of byLead) {
    const lead = leadById.get(leadId)!;
    const property =
      lead.listing_id && lead.listing_title
        ? {
            id: lead.listing_id,
            code: lead.property_code,
            title: lead.listing_title,
            locality: lead.listing_locality,
          }
        : null;
    const it = assemble(
      {
        key: `lead:${lead.id}`,
        lead_id: lead.id,
        name: lead.name || lead.mobile,
        phone: lead.mobile || null,
        whatsapp: lead.whatsapp_number || lead.mobile || null,
        status: lead.status,
        source: lead.source,
        agent_id: lead.assigned_to_user_id,
        agent_name: lead.agent_name,
        property,
        requirement: requirementLine(lead) ?? lead.project_name,
        created_at: lead.created_at,
        last_contact_at: lead.last_contact_at,
      },
      tasks,
    );
    if (it) items.push(it);
  }

  return items.sort((a, b) => {
    const g = GROUP_RANK[a.group] - GROUP_RANK[b.group];
    if (g) return g;
    // Overdue work: oldest due first. Today/upcoming: soonest first.
    const ta = sortTime(a);
    const tb = sortTime(b);
    if (a.primary.due_at && b.primary.due_at) return ta - tb;
    if (a.primary.due_at) return -1;
    if (b.primary.due_at) return 1;
    return KIND_RANK[a.primary.kind] - KIND_RANK[b.primary.kind] || ta - tb;
  });
}

export type QueueSummary = {
  now: number;
  today: number;
  upcoming: number;
  newNotContacted: number;
  byAgent: { agent_id: string | null; agent_name: string; now: number; today: number; upcoming: number; newNotContacted: number }[];
};

/** Workload counts for the team view (counts items, not tasks, so nothing doubles). */
export function summarizeQueue(items: QueueItem[]): QueueSummary {
  const agents = new Map<string, QueueSummary["byAgent"][number]>();
  const s: QueueSummary = { now: 0, today: 0, upcoming: 0, newNotContacted: 0, byAgent: [] };
  for (const it of items) {
    s[it.group] += 1;
    const isNew = it.primary.kind === "new_enquiry" || it.covers.some((c) => c.kind === "new_enquiry");
    if (isNew) s.newNotContacted += 1;
    const k = it.agent_id ?? "unassigned";
    const row =
      agents.get(k) ??
      { agent_id: it.agent_id, agent_name: it.agent_name ?? "Unassigned", now: 0, today: 0, upcoming: 0, newNotContacted: 0 };
    row[it.group] += 1;
    if (isNew) row.newNotContacted += 1;
    agents.set(k, row);
  }
  s.byAgent = [...agents.values()].sort(
    (a, b) =>
      (a.agent_id ? 0 : 1) - (b.agent_id ? 0 : 1) ||
      b.now - a.now ||
      b.today - a.today ||
      a.agent_name.localeCompare(b.agent_name),
  );
  return s;
}
