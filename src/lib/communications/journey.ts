export type JourneyStep =
  | { action: "send_whatsapp_template" | "send_sms" | "send_email" }
  | { action: "skip"; reason: "no_channel_consent" }
  | { action: "assign_representative" }
  | { action: "wait"; duration: "P1D" }
  | { action: "create_callback_task" };

/**
 * Plans a welcome journey. This does not send, reserve funds, or write rows.
 * Message copy and source eligibility stay in `automations/welcome.ts`.
 * Callers must pass channel-specific consent, not general lead consent.
 */
export function planLeadWelcome(input: {
  smsConsent: boolean;
  emailConsent: boolean;
  whatsappConsent: boolean;
  status: string;
}): JourneyStep[] {
  const steps: JourneyStep[] = [];
  if (input.whatsappConsent) steps.push({ action: "send_whatsapp_template" });
  else if (input.smsConsent) steps.push({ action: "send_sms" });
  else if (input.emailConsent) steps.push({ action: "send_email" });
  else steps.push({ action: "skip", reason: "no_channel_consent" });
  steps.push({ action: "assign_representative" });
  steps.push({ action: "wait", duration: "P1D" });
  if (input.status !== "converted") steps.push({ action: "create_callback_task" });
  return steps;
}
