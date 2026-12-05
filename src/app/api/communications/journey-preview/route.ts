import { NextResponse } from "next/server";
import {
  planCommunicationJourney,
  summarizeJourneySteps,
  type JourneyTrigger,
} from "@/lib/communications/journey";
import { assertLeadOwnedByAccount } from "@/lib/communications/send-guards";
import { leadHasWhatsAppConsent } from "@/lib/automations/welcome";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

/**
 * Phase 11/12: dry-run journey plan preview.
 * Never sends, never mutates wallet/leads/jobs, never touches providers.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;

  const body = (await request.json().catch(() => null)) as {
    trigger?: string;
    status?: string;
    previous_status?: string;
    sms_consent?: boolean;
    email_consent?: boolean;
    whatsapp_consent?: boolean;
    source_eligible?: boolean;
    has_assigned_rep?: boolean;
    lead_id?: string;
  } | null;

  let status = String(body?.status || "new");
  let smsConsent = Boolean(body?.sms_consent);
  let emailConsent = Boolean(body?.email_consent);
  let whatsappConsent = Boolean(body?.whatsapp_consent);
  let leadId: string | null = null;

  if (body?.lead_id) {
    const owned = await assertLeadOwnedByAccount(ctx.account.id, String(body.lead_id));
    if (!owned.ok) {
      return NextResponse.json({ error: "lead_not_found" }, { status: 404 });
    }
    const lead = await sqlOne<{
      id: string;
      status: string;
      consent: boolean | null;
      whatsapp_consent: boolean | null;
      sms_consent: boolean | null;
      email_consent: boolean | null;
    }>(
      `select id, status, consent, whatsapp_consent, sms_consent, email_consent
       from leads where account_id=$1 and id=$2`,
      [ctx.account.id, String(body.lead_id)],
    );
    if (!lead) {
      return NextResponse.json({ error: "lead_not_found" }, { status: 404 });
    }
    leadId = lead.id;
    status = lead.status;
    smsConsent = lead.sms_consent === true;
    emailConsent = lead.email_consent === true;
    whatsappConsent = leadHasWhatsAppConsent(lead);
  }

  const trigger = String(body?.trigger || "lead_created") as JourneyTrigger;
  const steps = planCommunicationJourney({
    trigger,
    status,
    previousStatus: body?.previous_status ?? null,
    smsConsent,
    emailConsent,
    whatsappConsent,
    sourceEligible: body?.source_eligible !== false,
    hasAssignedRep: Boolean(body?.has_assigned_rep),
  });

  return NextResponse.json({
    account_id: ctx.account.id,
    lead_id: leadId,
    trigger,
    steps,
    summary: summarizeJourneySteps(steps),
    side_effects: false,
    dispatched: false,
    wallet_touched: false,
    note: "Preview only. Consent, suppression, channel kill switches, and wallet billing are enforced at send time — never by this endpoint.",
  });
}
