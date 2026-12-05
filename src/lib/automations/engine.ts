import {
  planCommunicationJourney,
  type JourneyTrigger,
} from "@/lib/communications/journey";
import {
  assertChannelSendAllowed,
  assertLeadOwnedByAccount,
  automationEventDedupeKey,
  type SendChannel,
} from "@/lib/communications/send-guards";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import {
  isWelcomeEligibleSource,
  renderWelcomeMessage,
  leadHasWhatsAppConsent,
} from "@/lib/automations/welcome";

export type AutomationTrigger =
  | "lead_created"
  | "lead_assigned"
  | "agent_no_response"
  | "follow_up_overdue"
  | "site_visit_scheduled"
  | "site_visit_completed"
  | "quotation_generated"
  | "quotation_not_accepted"
  | "property_status_changed"
  | "lead_converted"
  | "enquiry_no_reply"
  | "lead_score_hot"
  | "callback_due"
  | "visit_reminder"
  | "lead_status_changed"
  | "property_match"
  | "price_reduction"
  | "campaign_reply";

const TRIGGER_ALIASES: Record<string, string[]> = {
  lead_created: [
    "lead_created",
    "new_lead",
    "new_property_lead",
    "new_contact",
    "property_enquiry",
  ],
  lead_assigned: ["lead_assigned"],
  agent_no_response: ["agent_no_response"],
  follow_up_overdue: ["follow_up_overdue"],
  site_visit_scheduled: ["site_visit_scheduled", "visit_scheduled", "site_visit_requested"],
  site_visit_completed: ["site_visit_completed", "visit_completed"],
  quotation_generated: ["quotation_generated"],
  quotation_not_accepted: ["quotation_not_accepted"],
  property_status_changed: ["property_status_changed"],
  lead_converted: ["lead_converted"],
  lead_status_changed: ["lead_status_changed"],
  property_match: ["property_match", "property_matching_preference"],
  price_reduction: ["price_reduction"],
  campaign_reply: ["campaign_reply", "campaign_reply_received"],
  enquiry_no_reply: ["enquiry_no_reply"],
};

/** Canonicalize Phase 11 aliases onto stable trigger keys for event dedupe. */
function canonicalTriggerKey(triggerKey: string): string {
  for (const [canonical, aliases] of Object.entries(TRIGGER_ALIASES)) {
    if (canonical === triggerKey || aliases.includes(triggerKey)) return canonical;
  }
  return triggerKey;
}

/**
 * Enqueue an automation job with duplicate prevention via dedupe_key.
 */
export async function enqueueAutomationJob(input: {
  accountId: string;
  triggerKey: string;
  leadId?: string | null;
  conversationId?: string | null;
  visitId?: string | null;
  ruleId?: string | null;
  payload?: Record<string, unknown>;
  demo?: boolean;
  availableAt?: Date;
  dedupeKey?: string | null;
}) {
  await ensureSeeded();

  if (input.leadId) {
    const owned = await assertLeadOwnedByAccount(input.accountId, input.leadId);
    if (!owned.ok) {
      return { ok: false as const, error: "lead_not_found" as const, queued: false as const };
    }
  }

  const triggerKey = canonicalTriggerKey(input.triggerKey);
  const dedupe =
    input.dedupeKey ??
    automationEventDedupeKey({
      triggerKey,
      ruleId: input.ruleId,
      leadId: input.leadId,
      visitId: input.visitId,
    });

  try {
    const row = await sqlOne<{ id: string }>(
      `insert into automation_jobs
        (account_id, rule_id, trigger_key, lead_id, conversation_id, visit_id,
         dedupe_key, status, demo, payload, available_at)
       values ($1,$2,$3,$4,$5,$6,$7,'queued',$8,$9::jsonb,$10)
       returning id`,
      [
        input.accountId,
        input.ruleId ?? null,
        triggerKey,
        input.leadId ?? null,
        input.conversationId ?? null,
        input.visitId ?? null,
        dedupe,
        input.demo !== false,
        JSON.stringify(input.payload || {}),
        (input.availableAt || new Date()).toISOString(),
      ],
    );
    return { ok: true as const, jobId: row?.id, queued: true as const };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("unique") || msg.includes("duplicate") || msg.includes("automation_jobs_dedupe")) {
      return { ok: true as const, queued: false as const, duplicate: true as const };
    }
    throw e;
  }
}

/** Find enabled rules matching a trigger and enqueue one job per rule (deduped). */
export async function fireAutomationTrigger(input: {
  accountId: string;
  triggerKey: string;
  leadId?: string | null;
  conversationId?: string | null;
  visitId?: string | null;
  payload?: Record<string, unknown>;
  demo?: boolean;
}) {
  await ensureSeeded();

  if (input.leadId) {
    const owned = await assertLeadOwnedByAccount(input.accountId, input.leadId);
    if (!owned.ok) {
      return {
        matched: 0,
        results: [],
        error: "lead_not_found" as const,
      };
    }
  }

  const triggerKey = canonicalTriggerKey(input.triggerKey);
  const aliases = TRIGGER_ALIASES[triggerKey] || [triggerKey];
  const rules = await sql<{
    id: string;
    trigger_key: string;
    template_name: string | null;
    channel: string | null;
    wait_hours: number | null;
    enabled: boolean;
  }>(
    `select id, trigger_key, template_name, channel, wait_hours, enabled
     from automation_rules
     where account_id=$1 and enabled=true`,
    [input.accountId],
  );

  const matched = rules.filter((r) => aliases.includes(r.trigger_key) || r.trigger_key === triggerKey);
  const results = [];
  for (const rule of matched) {
    const waitMs = Math.max(0, Number(rule.wait_hours || 0)) * 60 * 60 * 1000;
    const availableAt = new Date(Date.now() + waitMs);
    results.push(
      await enqueueAutomationJob({
        accountId: input.accountId,
        triggerKey,
        ruleId: rule.id,
        leadId: input.leadId,
        conversationId: input.conversationId,
        visitId: input.visitId,
        payload: { ...input.payload, template_name: rule.template_name, channel: rule.channel },
        demo: input.demo,
        availableAt,
        dedupeKey: automationEventDedupeKey({
          triggerKey,
          ruleId: rule.id,
          leadId: input.leadId,
          visitId: input.visitId,
        }),
      }),
    );
  }
  return { matched: matched.length, results };
}

async function markJob(
  jobId: string,
  accountId: string,
  status: string,
  extra: { last_error?: string | null; result_meta?: Record<string, unknown> } = {},
) {
  await sql(
    `update automation_jobs set
       status=$3,
       last_error=$4,
       result_meta=coalesce(result_meta, '{}'::jsonb) || coalesce($5::jsonb, '{}'::jsonb),
       finished_at=case when $3 in ('completed','failed','skipped','cancelled') then now() else finished_at end,
       updated_at=now()
     where id=$1 and account_id=$2`,
    [
      jobId,
      accountId,
      status,
      extra.last_error ?? null,
      extra.result_meta ? JSON.stringify(extra.result_meta) : null,
    ],
  );
}

async function executeJob(job: {
  id: string;
  account_id: string;
  rule_id: string | null;
  trigger_key: string;
  lead_id: string | null;
  conversation_id: string | null;
  visit_id: string | null;
  demo: boolean;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}) {
  const rule = job.rule_id
    ? await sqlOne<{
        id: string;
        name: string;
        channel: string | null;
        template_name: string | null;
        stop_on: string[] | null;
        config: Record<string, unknown> | null;
        enabled: boolean;
      }>(`select * from automation_rules where id=$1 and account_id=$2`, [
        job.rule_id,
        job.account_id,
      ])
    : null;

  if (rule && !rule.enabled) {
    await markJob(job.id, job.account_id, "skipped", { last_error: "rule_disabled" });
    return;
  }

  const lead = job.lead_id
    ? await sqlOne<{
        id: string;
        name: string | null;
        mobile: string;
        email: string | null;
        status: string;
        consent: boolean;
        whatsapp_consent: boolean | null;
        sms_consent: boolean | null;
        email_consent: boolean | null;
        listing_id: string | null;
        preferred_location: string | null;
      }>(`select * from leads where id=$1 and account_id=$2`, [job.lead_id, job.account_id])
    : null;

  // Cross-tenant or deleted lead referenced on the job — do not send.
  if (job.lead_id && !lead) {
    await markJob(job.id, job.account_id, "failed", {
      last_error: "lead_not_found",
    });
    return;
  }

  if (lead && ["converted", "lost", "opted_out"].includes(lead.status)) {
    await markJob(job.id, job.account_id, "skipped", {
      last_error: `stop_on_lead_status:${lead.status}`,
    });
    return;
  }

  const channel = String(rule?.channel || job.payload.channel || "whatsapp");
  const templateName = String(
    rule?.template_name || job.payload.template_name || job.trigger_key,
  );

  // Phase 11/12: plan journey for logging / skip decisions (no auto side effects here).
  if (lead) {
    const journeyTrigger = (job.trigger_key || "lead_created") as JourneyTrigger;
    const plan = planCommunicationJourney({
      trigger: journeyTrigger,
      status: lead.status,
      smsConsent: lead.sms_consent === true,
      emailConsent: lead.email_consent === true,
      whatsappConsent: leadHasWhatsAppConsent(lead),
      sourceEligible:
        typeof job.payload.source === "string"
          ? isWelcomeEligibleSource(String(job.payload.source))
          : true,
      hasAssignedRep: Boolean(job.payload.assigned_to_user_id),
    });
    const first = plan[0];
    if (first?.action === "skip" && channel !== "internal") {
      await markJob(job.id, job.account_id, "skipped", {
        last_error: first.reason,
        result_meta: { journey_plan: plan },
      });
      return;
    }
  }

  // Early consent gates (still re-checked immediately before provider send).
  if ((channel === "whatsapp" || channel === "sms" || channel === "email") && lead) {
    const gate = await assertChannelSendAllowed({
      accountId: job.account_id,
      channel: channel as SendChannel,
      leadId: lead.id,
      phone: lead.mobile,
      email: lead.email,
      leadStatus: lead.status,
      whatsappConsent: lead.whatsapp_consent,
      legacyConsent: lead.consent,
    });
    if (!gate.allowed) {
      await markJob(job.id, job.account_id, "skipped", {
        last_error: gate.reason,
      });
      await sql(
        `insert into automation_execution_logs
          (account_id, rule_id, status, detail, trigger_event, channel, lead_name)
         values ($1,$2,'skipped',$3,$4,$5,$6)`,
        [
          job.account_id,
          job.rule_id,
          `Blocked: ${gate.reason}`,
          job.trigger_key,
          channel,
          lead.name,
        ],
      );
      return;
    }
  }

  if (channel === "whatsapp" && lead?.mobile) {
    // Authoritative re-check immediately before provider call.
    const preSend = await assertChannelSendAllowed({
      accountId: job.account_id,
      channel: "whatsapp",
      leadId: lead.id,
      phone: lead.mobile,
      email: lead.email,
      leadStatus: lead.status,
      whatsappConsent: lead.whatsapp_consent,
      legacyConsent: lead.consent,
    });
    if (!preSend.allowed) {
      await markJob(job.id, job.account_id, "skipped", {
        last_error: preSend.reason,
        result_meta: { blocked_at: "pre_send" },
      });
      return;
    }

    const account = await sqlOne<{ business_name: string | null; slug: string }>(
      `select business_name, slug from accounts where id=$1`,
      [job.account_id],
    );
    const listing = lead.listing_id
      ? await sqlOne<{ title: string }>(
          `select title from listings where id=$1 and account_id=$2`,
          [lead.listing_id, job.account_id],
        )
      : null;

    const body = renderWelcomeMessage({
      customerName: lead.name || "there",
      propertyTitle: listing?.title || lead.preferred_location || "our property",
      dealerName: account?.business_name || "our team",
      templateKey: templateName,
    });

    const send = await sendWhatsAppText({
      accountId: job.account_id,
      toWaId: lead.mobile,
      body,
      templateName,
      forceDemo: job.demo,
    });

    // Persist conversation trail
    let conversationId = job.conversation_id;
    if (!conversationId) {
      const existing = await sqlOne<{ id: string }>(
        `select id from conversations where account_id=$1 and wa_id=$2`,
        [job.account_id, lead.mobile.replace(/\D/g, "").slice(-12)],
      );
      if (existing) conversationId = existing.id;
      else {
        const created = await sqlOne<{ id: string }>(
          `insert into conversations
            (account_id, wa_id, customer_name, status, inbox_status, lead_id, unread_count, last_message_at)
           values ($1,$2,$3,'open','open',$4,0,now())
           returning id`,
          [
            job.account_id,
            lead.mobile.replace(/\D/g, "").slice(-12),
            lead.name,
            lead.id,
          ],
        );
        conversationId = created?.id ?? null;
      }
    }

    if (conversationId) {
      await sql(
        `insert into conversation_messages
          (conversation_id, account_id, direction, body, is_automated,
           delivery_status, provider_message_id, error_message)
         values ($1,$2,'outbound',$3,true,$4,$5,$6)`,
        [
          conversationId,
          job.account_id,
          body,
          send.delivery_status,
          send.ok && "provider_message_id" in send ? send.provider_message_id : null,
          send.ok ? null : "error" in send ? send.error : null,
        ],
      );
      await sql(
        `update conversations set last_message_at=now() where id=$1 and account_id=$2`,
        [conversationId, job.account_id],
      );
    }

    await sql(
      `insert into automation_execution_logs
        (account_id, rule_id, status, detail, trigger_event, channel, message_preview, lead_name)
       values ($1,$2,$3,$4,$5,'whatsapp',$6,$7)`,
      [
        job.account_id,
        job.rule_id,
        send.ok ? (send.simulated ? "simulated" : "success") : "failed",
        send.ok
          ? send.simulated
            ? "Demo simulated WhatsApp (not delivered to Meta)"
            : "WhatsApp Cloud API accepted message"
          : `WhatsApp send failed: ${"error" in send ? send.error : "unknown"}`,
        job.trigger_key,
        body.slice(0, 180),
        lead.name,
      ],
    );

    if (!send.ok) {
      if (job.attempts + 1 < job.max_attempts) {
        const backoffMin = Math.pow(2, job.attempts) * 5;
        await sql(
          `update automation_jobs set
             status='queued',
             attempts=attempts+1,
             last_error=$3,
             available_at=now() + ($4 || ' minutes')::interval,
             updated_at=now()
           where id=$1 and account_id=$2`,
          [job.id, job.account_id, "error" in send ? send.error : "send_failed", String(backoffMin)],
        );
        return;
      }
      await markJob(job.id, job.account_id, "failed", {
        last_error: "error" in send ? send.error : "send_failed",
        result_meta: { delivery_status: send.delivery_status },
      });
      return;
    }

    await markJob(job.id, job.account_id, "completed", {
      result_meta: {
        delivery_status: send.delivery_status,
        simulated: send.simulated,
        mode: send.mode,
      },
    });
    return;
  }

  // Internal / email / non-WA actions: log + create follow-up when configured
  if (job.trigger_key === "lead_assigned" || channel === "internal") {
    await sql(
      `insert into automation_execution_logs
        (account_id, rule_id, status, detail, trigger_event, channel, lead_name)
       values ($1,$2,'success',$3,$4,$5,$6)`,
      [
        job.account_id,
        job.rule_id,
        "Agent notified (in-app)",
        job.trigger_key,
        channel,
        lead?.name ?? null,
      ],
    );
    await markJob(job.id, job.account_id, "completed", {
      result_meta: { action: "notify_agent" },
    });
    return;
  }

  if (job.trigger_key === "follow_up_overdue" && lead) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'follow_up',$3,$4::jsonb)`,
      [
        job.account_id,
        lead.id,
        "Automation created follow-up reminder",
        JSON.stringify({ trigger: job.trigger_key, rule_id: job.rule_id }),
      ],
    );
    await markJob(job.id, job.account_id, "completed", {
      result_meta: { action: "create_follow_up" },
    });
    return;
  }

  // SMS/email automation channels: consent already gated; no live provider send in this path.
  if ((channel === "sms" || channel === "email") && lead) {
    await sql(
      `insert into automation_execution_logs
        (account_id, rule_id, status, detail, trigger_event, channel, lead_name)
       values ($1,$2,'skipped',$3,$4,$5,$6)`,
      [
        job.account_id,
        job.rule_id,
        `${channel} automation send deferred (use campaigns/dispatch for billable sends)`,
        job.trigger_key,
        channel,
        lead.name,
      ],
    );
    await markJob(job.id, job.account_id, "skipped", {
      last_error: `${channel}_send_not_enabled_on_automation_path`,
      result_meta: { action: "deferred_to_campaign_dispatch" },
    });
    return;
  }

  await sql(
    `insert into automation_execution_logs
      (account_id, rule_id, status, detail, trigger_event, channel)
     values ($1,$2,'success',$3,$4,$5)`,
    [
      job.account_id,
      job.rule_id,
      `Processed trigger ${job.trigger_key}`,
      job.trigger_key,
      channel,
    ],
  );
  await markJob(job.id, job.account_id, "completed", { result_meta: { action: "generic" } });
}

/**
 * Process queued automation jobs (DB-backed worker; no Redis/BullMQ required).
 */
export async function processAutomationJobs(opts?: {
  limit?: number;
  accountId?: string;
  skipReclaim?: boolean;
}) {
  await ensureSeeded();
  if (!opts?.skipReclaim) {
    const { reclaimStaleJobs } = await import("@/lib/jobs/recovery");
    await reclaimStaleJobs({
      queues: ["automation_jobs"],
      accountId: opts?.accountId,
    });
  }
  const limit = Math.min(50, Math.max(1, opts?.limit ?? 10));
  const jobs = opts?.accountId
    ? await sql<{
        id: string;
        account_id: string;
        rule_id: string | null;
        trigger_key: string;
        lead_id: string | null;
        conversation_id: string | null;
        visit_id: string | null;
        demo: boolean;
        payload: Record<string, unknown>;
        attempts: number;
        max_attempts: number;
      }>(
        `update automation_jobs set status='processing', started_at=now(), updated_at=now()
         where id in (
           select id from automation_jobs
           where account_id=$1 and status='queued' and available_at <= now()
           order by available_at, created_at
           limit $2
           for update skip locked
         )
         returning *`,
        [opts.accountId, limit],
      )
    : await sql<{
        id: string;
        account_id: string;
        rule_id: string | null;
        trigger_key: string;
        lead_id: string | null;
        conversation_id: string | null;
        visit_id: string | null;
        demo: boolean;
        payload: Record<string, unknown>;
        attempts: number;
        max_attempts: number;
      }>(
        `update automation_jobs set status='processing', started_at=now(), updated_at=now()
         where id in (
           select id from automation_jobs
           where status='queued' and available_at <= now()
           order by available_at, created_at
           limit $1
           for update skip locked
         )
         returning *`,
        [limit],
      );

  for (const job of jobs) {
    const payload =
      typeof job.payload === "string"
        ? (JSON.parse(job.payload) as Record<string, unknown>)
        : job.payload || {};
    try {
      await executeJob({ ...job, payload });
    } catch (e) {
      const err = e instanceof Error ? e.message : "job_error";
      if (job.attempts + 1 < job.max_attempts) {
        const backoffMinutes = Math.min(60, 2 ** Math.max(0, job.attempts));
        await sql(
          `update automation_jobs set
             status='queued', attempts=attempts+1, last_error=$3,
             available_at=now() + make_interval(mins => $4::int), updated_at=now()
           where id=$1 and account_id=$2`,
          [job.id, job.account_id, err, backoffMinutes],
        );
      } else {
        await markJob(job.id, job.account_id, "failed", { last_error: err });
      }
    }
  }

  return { processed: jobs.length };
}

export async function retryAutomationJob(accountId: string, jobId: string) {
  const job = await sqlOne<{
    id: string;
    status: string;
    attempts: number;
    max_attempts: number;
    last_error: string | null;
    result_meta: Record<string, unknown> | null;
  }>(
    `select id, status, attempts, max_attempts, last_error, result_meta
     from automation_jobs where account_id=$1 and id=$2`,
    [accountId, jobId],
  );
  if (!job) return { ok: false as const, error: "not_found" };
  // Consent / planner skips are terminal for this event key — do not re-blast.
  if (job.status === "skipped") {
    return { ok: false as const, error: "not_retryable_skipped" };
  }
  if (!["failed", "cancelled"].includes(job.status)) {
    return { ok: false as const, error: "not_retryable" };
  }
  if (job.attempts >= job.max_attempts) {
    return { ok: false as const, error: "max_attempts_exhausted" };
  }

  const prevMeta =
    typeof job.result_meta === "string"
      ? (JSON.parse(job.result_meta) as Record<string, unknown>)
      : job.result_meta || {};
  const history = Array.isArray(prevMeta.retry_history)
    ? [...(prevMeta.retry_history as unknown[])]
    : [];
  history.push({
    at: new Date().toISOString(),
    previous_status: job.status,
    last_error: job.last_error,
    attempts: job.attempts,
  });

  await sql(
    `update automation_jobs set
       status='queued',
       available_at=now(),
       finished_at=null,
       result_meta=$3::jsonb,
       updated_at=now()
     where account_id=$1 and id=$2`,
    [
      accountId,
      jobId,
      JSON.stringify({
        ...prevMeta,
        retry_history: history,
        previous_last_error: job.last_error,
      }),
    ],
  );
  return { ok: true as const };
}

export async function listAutomationJobs(accountId: string, limit = 50) {
  return sql(
    `select j.*, r.name as rule_name
     from automation_jobs j
     left join automation_rules r on r.id = j.rule_id
     where j.account_id=$1
     order by j.created_at desc
     limit $2`,
    [accountId, limit],
  );
}
