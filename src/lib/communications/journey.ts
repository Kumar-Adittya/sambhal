/**
 * Phase 11 – Marketing automation journey planners.
 *
 * These functions only plan steps. They do not send messages, reserve wallet
 * funds, or write database rows. Callers (automation engine / UI preview) must
 * enforce consent, channel kill switches, and billing before any send.
 */

export type JourneyTrigger =
  | "new_property_lead"
  | "new_contact"
  | "property_enquiry"
  | "site_visit_requested"
  | "site_visit_completed"
  | "lead_status_changed"
  | "property_matching_preference"
  | "price_reduction"
  | "campaign_reply_received"
  /** Legacy / automation_rules trigger keys */
  | "lead_created"
  | "lead_assigned"
  | "enquiry_no_reply"
  | "site_visit_scheduled";

export type JourneyStep =
  | { action: "send_whatsapp_template" | "send_sms" | "send_email"; note?: string }
  | { action: "skip"; reason: string }
  | { action: "assign_representative" }
  | { action: "notify_sales_rep" }
  | { action: "update_lead_status"; status: string }
  | { action: "create_callback_task" | "create_follow_up_task" }
  | { action: "wait"; duration: "P1D" | "PT1H" | "P3D" }
  | { action: "evaluate_conditions"; condition: string };

export type JourneyConsent = {
  smsConsent: boolean;
  emailConsent: boolean;
  whatsappConsent: boolean;
};

export type JourneyPlanContext = JourneyConsent & {
  status: string;
  trigger: JourneyTrigger;
  previousStatus?: string | null;
  hasAssignedRep?: boolean;
  sourceEligible?: boolean;
};

/** Map product-facing Phase 11 triggers onto automation_rules trigger_key values. */
export function toAutomationTriggerKey(trigger: JourneyTrigger): string {
  switch (trigger) {
    case "new_property_lead":
    case "new_contact":
    case "property_enquiry":
      return "lead_created";
    case "site_visit_requested":
      return "site_visit_scheduled";
    case "site_visit_completed":
      return "site_visit_completed";
    case "lead_status_changed":
      return "lead_status_changed";
    case "property_matching_preference":
      return "property_match";
    case "price_reduction":
      return "price_reduction";
    case "campaign_reply_received":
      return "campaign_reply";
    default:
      return trigger;
  }
}

function firstConsentedChannel(input: JourneyConsent): JourneyStep {
  if (input.whatsappConsent) {
    return { action: "send_whatsapp_template", note: "Use approved welcome/follow-up template" };
  }
  if (input.smsConsent) {
    return { action: "send_sms", note: "Requires DLT-approved template in live mode" };
  }
  if (input.emailConsent) {
    return { action: "send_email", note: "Transactional/welcome copy only" };
  }
  return { action: "skip", reason: "no_channel_consent" };
}

/**
 * Plans a welcome journey. This does not send, reserve funds, or write rows.
 * Message copy and source eligibility stay in `automations/welcome.ts`.
 */
export function planLeadWelcome(input: {
  smsConsent: boolean;
  emailConsent: boolean;
  whatsappConsent: boolean;
  status: string;
}): JourneyStep[] {
  const steps: JourneyStep[] = [firstConsentedChannel(input)];
  steps.push({ action: "assign_representative" });
  steps.push({ action: "wait", duration: "P1D" });
  if (input.status !== "converted") steps.push({ action: "create_callback_task" });
  return steps;
}

/**
 * Generic planner for Phase 11 event-driven journeys.
 * Returns an ordered step list for preview / future runner — no side effects.
 */
export function planCommunicationJourney(ctx: JourneyPlanContext): JourneyStep[] {
  const trigger = ctx.trigger;
  const sourceOk = ctx.sourceEligible !== false;

  if (["opted_out", "lost"].includes(ctx.status)) {
    return [{ action: "skip", reason: `stop_on_lead_status:${ctx.status}` }];
  }

  switch (trigger) {
    case "new_property_lead":
    case "new_contact":
    case "property_enquiry":
    case "lead_created": {
      if (!sourceOk) return [{ action: "skip", reason: "source_not_eligible_for_welcome" }];
      return planLeadWelcome(ctx);
    }
    case "lead_assigned": {
      const steps: JourneyStep[] = [{ action: "notify_sales_rep" }];
      if (!ctx.hasAssignedRep) steps.unshift({ action: "assign_representative" });
      return steps;
    }
    case "site_visit_requested":
    case "site_visit_scheduled": {
      return [
        firstConsentedChannel(ctx),
        { action: "create_follow_up_task" },
        { action: "wait", duration: "PT1H" },
        { action: "notify_sales_rep" },
      ];
    }
    case "site_visit_completed": {
      return [
        firstConsentedChannel(ctx),
        { action: "update_lead_status", status: "follow_up_required" },
        { action: "wait", duration: "P1D" },
        { action: "create_callback_task" },
      ];
    }
    case "lead_status_changed": {
      if (ctx.status === "converted") {
        return [{ action: "skip", reason: "converted_no_callback" }];
      }
      if (ctx.previousStatus === ctx.status) {
        return [{ action: "skip", reason: "status_unchanged" }];
      }
      return [
        { action: "evaluate_conditions", condition: `status:${ctx.previousStatus || "any"}→${ctx.status}` },
        { action: "notify_sales_rep" },
        { action: "create_follow_up_task" },
      ];
    }
    case "property_matching_preference":
    case "price_reduction": {
      return [
        { action: "evaluate_conditions", condition: "preference_or_price_match" },
        firstConsentedChannel(ctx),
        { action: "notify_sales_rep" },
      ];
    }
    case "campaign_reply_received": {
      return [
        { action: "update_lead_status", status: "contacted" },
        { action: "notify_sales_rep" },
        { action: "assign_representative" },
      ];
    }
    case "enquiry_no_reply": {
      return [
        { action: "wait", duration: "P1D" },
        firstConsentedChannel(ctx),
        { action: "create_callback_task" },
      ];
    }
    default: {
      return [{ action: "skip", reason: `unsupported_trigger:${trigger}` }];
    }
  }
}

/** Whether the plan includes any customer-facing send action. */
export function journeyWouldMessageCustomer(steps: JourneyStep[]) {
  return steps.some(
    (s) =>
      s.action === "send_whatsapp_template" ||
      s.action === "send_sms" ||
      s.action === "send_email",
  );
}

export function summarizeJourneySteps(steps: JourneyStep[]) {
  return steps.map((step) => {
    if (step.action === "skip") return `skip (${step.reason})`;
    if (step.action === "wait") return `wait ${step.duration}`;
    if (step.action === "update_lead_status") return `status → ${step.status}`;
    if (step.action === "evaluate_conditions") return `if ${step.condition}`;
    if ("note" in step && step.note) return `${step.action}: ${step.note}`;
    return step.action;
  });
}
