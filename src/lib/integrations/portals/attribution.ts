import { PORTAL_SOURCE_VALUES } from "./types";

/** Map microsite query params to lead/event source without changing public URLs/slugs. */
export function resolveEnquirySource(input: {
  qr?: string;
  src?: string;
  source?: string;
  utm_source?: string;
  fallback?: string;
}): string {
  if (input.qr) return "qr";
  const raw = String(input.src || input.source || input.utm_source || "")
    .trim()
    .toLowerCase();
  if (!raw) return input.fallback || "website";

  const aliases: Record<string, string> = {
    website: "website",
    web: "website",
    qr: "qr",
    whatsapp: "whatsapp",
    wa: "whatsapp",
    "99acres": "99acres",
    ninetynineacres: "99acres",
    housing: "housing",
    "housing.com": "housing",
    magicbricks: "magicbricks",
    justdial: "justdial",
    jd: "justdial",
    nobroker: "nobroker",
  };

  const mapped = aliases[raw] || raw;
  if ((PORTAL_SOURCE_VALUES as readonly string[]).includes(mapped)) return mapped;
  return mapped.slice(0, 40) || input.fallback || "website";
}
