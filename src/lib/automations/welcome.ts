/**
 * Lead welcome messaging helpers.
 * Never send without consent / eligibility — callers must gate.
 */

export function leadHasWhatsAppConsent(lead: {
  consent?: boolean | null;
  whatsapp_consent?: boolean | null;
  status?: string | null;
}): boolean {
  if (lead.status === "opted_out" || lead.status === "lost") return false;
  if (lead.whatsapp_consent === true) return true;
  if (lead.whatsapp_consent === false) return false;
  return Boolean(lead.consent);
}

export function renderWelcomeMessage(input: {
  customerName: string;
  propertyTitle: string;
  dealerName: string;
  templateKey?: string;
}) {
  const key = input.templateKey || "welcome_qualify";
  if (key === "followup_day1") {
    return `Hi ${input.customerName}, just checking in — I shortlisted a few options related to ${input.propertyTitle}. Want me to share them?\n\nRegards,\n${input.dealerName}`;
  }
  if (key.includes("visit")) {
    return `Hello ${input.customerName},\n\nThis is a reminder about your site visit for ${input.propertyTitle}.\n\nRegards,\n${input.dealerName}`;
  }
  return `Hello ${input.customerName},

Thank you for your interest in ${input.propertyTitle}.

Our property consultant will contact you shortly.

Would you like to schedule a site visit?

Regards,
${input.dealerName}`;
}

/** Sources that may trigger automated welcome when consent allows. */
export const WELCOME_ELIGIBLE_SOURCES = [
  "99acres",
  "housing",
  "magicbricks",
  "justdial",
  "nobroker",
  "microsite",
  "website",
  "manual",
  "enquiry",
] as const;

export function isWelcomeEligibleSource(source: string | null | undefined) {
  if (!source) return false;
  const s = source.toLowerCase();
  return WELCOME_ELIGIBLE_SOURCES.some((x) => s.includes(x)) || s === "manual";
}
