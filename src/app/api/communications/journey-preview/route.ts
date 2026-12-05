import { NextResponse } from "next/server";
import {
  planCommunicationJourney,
  summarizeJourneySteps,
  type JourneyTrigger,
} from "@/lib/communications/journey";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

/**
 * Phase 11: dry-run journey plan preview. Never sends or mutates wallet/leads.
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
  } | null;

  const trigger = String(body?.trigger || "lead_created") as JourneyTrigger;
  const steps = planCommunicationJourney({
    trigger,
    status: String(body?.status || "new"),
    previousStatus: body?.previous_status ?? null,
    smsConsent: Boolean(body?.sms_consent),
    emailConsent: Boolean(body?.email_consent),
    whatsappConsent: Boolean(body?.whatsapp_consent),
    sourceEligible: body?.source_eligible !== false,
    hasAssignedRep: Boolean(body?.has_assigned_rep),
  });

  return NextResponse.json({
    trigger,
    steps,
    summary: summarizeJourneySteps(steps),
    side_effects: false,
    note: "Preview only. Consent, channel kill switches, and wallet billing are enforced at send time.",
  });
}
