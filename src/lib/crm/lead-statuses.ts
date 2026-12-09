/** Version 1 operational lead statuses — no scoring / temperature labels. */

export const V1_LEAD_STATUSES = [
  "new",
  "contacted",
  "interested",
  "site_visit_scheduled",
  "follow_up_required",
  "converted",
  "lost",
] as const;

export type V1LeadStatus = (typeof V1_LEAD_STATUSES)[number];

/** Legacy statuses still readable from historical rows. */
export const LEGACY_LEAD_STATUSES = [
  "qualified",
  "site_visit_completed",
  "negotiation",
  "quotation_sent",
  "not_interested",
  "opted_out",
] as const;

export const ALL_LEAD_STATUSES = [...V1_LEAD_STATUSES, ...LEGACY_LEAD_STATUSES] as const;

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  interested: "Interested",
  site_visit_scheduled: "Site Visit Scheduled",
  follow_up_required: "Follow-up Required",
  converted: "Converted",
  lost: "Lost",
  qualified: "Qualified (legacy)",
  site_visit_completed: "Site Visit Completed (legacy)",
  negotiation: "Negotiation (legacy)",
  quotation_sent: "Quotation Sent (legacy)",
  not_interested: "Not Interested (legacy)",
  opted_out: "Opted Out (legacy)",
};

/** Map legacy / free-form status into a V1 operational status for new writes. */
export function normalizeLeadStatus(raw: string | null | undefined): V1LeadStatus {
  const s = (raw || "new").toLowerCase().trim();
  if ((V1_LEAD_STATUSES as readonly string[]).includes(s)) return s as V1LeadStatus;
  switch (s) {
    case "qualified":
    case "negotiation":
      return "interested";
    case "site_visit_completed":
      return "site_visit_scheduled";
    case "quotation_sent":
      return "follow_up_required";
    case "not_interested":
    case "opted_out":
      return "lost";
    default:
      return "new";
  }
}

export const LEAD_SOURCES = [
  "website",
  "whatsapp",
  "meta_ads",
  "facebook",
  "instagram",
  "99acres",
  "housing",
  "magicbricks",
  "justdial",
  "nobroker",
  "manual",
  "callback",
  "site_visit",
  "quotation",
  "campaign",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export function normalizeLeadSource(raw: string | null | undefined): string {
  const s = (raw || "manual").toLowerCase().trim().replace(/\s+/g, "_");
  const aliases: Record<string, string> = {
    microsite: "website",
    web: "website",
    wa: "whatsapp",
    "meta ads": "meta_ads",
    meta: "meta_ads",
    fb: "facebook",
    ig: "instagram",
    "housing.com": "housing",
    housing_com: "housing",
  };
  return aliases[s] || s;
}

/** "Lost" states. Leads sitting here for ARCHIVE_AFTER_DAYS are auto-archived. */
export const LOST_STATUSES = ["lost", "not_interested"] as const;

/** Closed = finished either way. Everything else counts as open / active. */
export const CLOSED_STATUSES = ["converted", "lost", "not_interested", "opted_out"] as const;

export const ARCHIVE_AFTER_DAYS = 90;

export function isLostStatus(status: string | null | undefined) {
  return (LOST_STATUSES as readonly string[]).includes(String(status || ""));
}
