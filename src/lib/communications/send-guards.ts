import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import {
  isAddressSuppressed,
  isWhatsAppOptedOut,
} from "@/lib/communications/suppression";
import { leadHasWhatsAppConsent } from "@/lib/automations/welcome";
import { sqlOne } from "@/lib/db";

export type SendChannel = "sms" | "email" | "whatsapp";

/**
 * Final pre-dispatch gate for automation (and shared) customer sends.
 * Planner skips are advisory; this check is authoritative.
 */
export async function assertChannelSendAllowed(input: {
  accountId: string;
  channel: SendChannel;
  leadId?: string | null;
  phone?: string | null;
  email?: string | null;
  leadStatus?: string | null;
  whatsappConsent?: boolean | null;
  legacyConsent?: boolean | null;
}): Promise<{ allowed: true } | { allowed: false; reason: string }> {
  if (input.leadStatus && ["opted_out", "lost"].includes(input.leadStatus)) {
    return { allowed: false, reason: `stop_on_lead_status:${input.leadStatus}` };
  }

  const address =
    input.channel === "email" ? input.email || "" : input.phone || "";
  if (!address.trim()) {
    return { allowed: false, reason: "missing_address" };
  }

  if (await isAddressSuppressed(input.accountId, input.channel, address)) {
    return { allowed: false, reason: "suppressed" };
  }

  if (input.channel === "whatsapp") {
    if (await isWhatsAppOptedOut(input.accountId, address)) {
      return { allowed: false, reason: "whatsapp_opted_out" };
    }
    const allowed = leadHasWhatsAppConsent({
      status: input.leadStatus,
      whatsapp_consent: input.whatsappConsent,
      consent: input.legacyConsent,
    });
    if (!allowed) {
      // Also accept explicit promotional preference when lead flags are unknown.
      const promo = await hasPromotionalChannelConsent({
        accountId: input.accountId,
        channel: "whatsapp",
        leadId: input.leadId,
        phone: input.phone,
      });
      if (!promo) return { allowed: false, reason: "whatsapp_consent_missing" };
    }
    return { allowed: true };
  }

  const promo = await hasPromotionalChannelConsent({
    accountId: input.accountId,
    channel: input.channel,
    leadId: input.leadId,
    phone: input.phone,
    email: input.email,
  });
  if (!promo) {
    return { allowed: false, reason: `${input.channel}_consent_missing` };
  }
  return { allowed: true };
}

/** Reject cross-tenant lead IDs before enqueue / preview. */
export async function assertLeadOwnedByAccount(
  accountId: string,
  leadId: string,
): Promise<{ ok: true } | { ok: false; error: "lead_not_found" }> {
  const row = await sqlOne<{ id: string }>(
    `select id from leads where account_id = $1 and id = $2`,
    [accountId, leadId],
  );
  if (!row) return { ok: false, error: "lead_not_found" };
  return { ok: true };
}

/** Stable event/execution idempotency key for automation jobs. */
export function automationEventDedupeKey(input: {
  triggerKey: string;
  ruleId?: string | null;
  leadId?: string | null;
  visitId?: string | null;
}) {
  return `event:${input.triggerKey}:${input.ruleId || "any"}:${input.leadId || "none"}:${input.visitId || "none"}`;
}
