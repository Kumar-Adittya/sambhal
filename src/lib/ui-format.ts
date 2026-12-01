import { formatInr } from "@/lib/utils";

export const LEAD_STATUS_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  interested: "Interested",
  site_visit_scheduled: "Site Visit Scheduled",
  follow_up_required: "Follow-up Required",
  converted: "Converted",
  lost: "Lost",
  // legacy statuses still readable from historical rows
  qualified: "Qualified",
  site_visit_completed: "Visited",
  negotiation: "Negotiation",
  quotation_sent: "Quotation sent",
};

export const LEAD_STATUS_TONE: Record<string, string> = {
  interested: "brand",
  follow_up_required: "warning",
  qualified: "brand",
  site_visit_scheduled: "brand",
  site_visit_completed: "brand",
  quotation_sent: "brand",
  negotiation: "warning",
  converted: "success",
  lost: "danger",
};

export const SOURCE_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  website: "Website",
  microsite: "Microsite",
  facebook: "Facebook",
  instagram: "Instagram",
  qr: "QR code",
  referral: "Referral",
  manual: "Manual",
  csv: "CSV import",
  sheet: "Google Sheet",
  campaign: "Campaign",
  "99acres": "99acres",
  housing: "Housing.com",
  magicbricks: "Magicbricks",
  justdial: "Justdial",
  nobroker: "NoBroker",
};

export function sourceLabel(source: string | null | undefined) {
  if (!source) return "—";
  return SOURCE_LABEL[source] ?? source.charAt(0).toUpperCase() + source.slice(1).replaceAll("_", " ");
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "?"
  );
}

/** ₹85 L, ₹4.8 Cr. Falls back to full INR below one lakh. */
export function inrCompact(v: number | null | undefined) {
  if (v == null || Number.isNaN(Number(v))) return "—";
  const n = Number(v);
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")} L`;
  return formatInr(n);
}

export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", then a short date. */
export function relativeTime(value: string | Date | null | undefined, now = new Date()) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  const diff = (now.getTime() - d.getTime()) / 1000;
  if (diff < 0) return shortDate(d);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 172800) return "Yesterday";
  return shortDate(d);
}

export function shortDate(d: Date) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(d);
}

export function timeOfDay(d: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}
