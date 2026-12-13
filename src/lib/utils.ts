import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(value: number | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    // Pin to dealer time: servers (Vercel) run in UTC, which showed IST times 5h30m off.
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

/**
 * Demo data uses fictional numbers: +91 followed by a national number that
 * starts with 0 (e.g. 910000010001). No Indian subscriber number starts with
 * 0, so these can't reach anyone; the UI hides call/WhatsApp actions for them.
 */
export function isFictionalPhone(phone: string | null | undefined) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const national =
    digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 10 ? digits : null;
  return national !== null && national.startsWith("0");
}

/** Normalize Indian mobiles to wa.me digits (91XXXXXXXXXX). */
export function normalizeWhatsAppDigits(phone: string | null | undefined) {
  let digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) digits = `91${digits}`;
  else if (digits.length === 11 && digits.startsWith("0")) digits = `91${digits.slice(1)}`;
  else if (digits.length === 12 && digits.startsWith("91")) { /* already E.164-ish */ }
  else if (digits.startsWith("91") && digits.length > 12) digits = digits.slice(0, 12);
  return digits;
}

export function whatsappLink(phone: string, message: string) {
  const digits = normalizeWhatsAppDigits(phone);
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Build a display address without repeating locality/road segments already
 * present in the street address (common when address embeds locality).
 */
export function formatPropertyAddress(parts: {
  address?: string | null;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
}) {
  const chunks: string[] = [];
  const seen = new Set<string>();
  for (const raw of [parts.address, parts.locality, parts.city, parts.state, parts.pincode]) {
    const part = String(raw ?? "").trim();
    if (!part) continue;
    const key = part.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    // Skip if this segment is already contained in a previous longer chunk.
    if ([...seen].some((s) => s.includes(key) || key.includes(s))) {
      // Prefer the longer form already kept; skip shorter duplicates.
      const longerExists = [...chunks].some((c) => c.toLowerCase().replace(/\s+/g, " ").includes(key));
      if (longerExists) continue;
      // Replace shorter prior chunk with this longer one.
      const idx = chunks.findIndex((c) => key.includes(c.toLowerCase().replace(/\s+/g, " ")));
      if (idx >= 0) {
        seen.delete(chunks[idx].toLowerCase().replace(/\s+/g, " "));
        chunks[idx] = part;
        seen.add(key);
        continue;
      }
    }
    chunks.push(part);
    seen.add(key);
  }
  return chunks.join(", ") || "";
}

export function calcQuotationTotal(input: {
  negotiated_price?: number;
  property_price?: number;
  brokerage?: number;
  registration_charges?: number;
  stamp_duty?: number;
  maintenance?: number;
  parking_charges?: number;
  legal_charges?: number;
  additional_charges?: number;
  taxes?: number;
  discount?: number;
  /** Explicitly ignored — token/booking are advances, not part of consideration. */
  token_amount?: number;
  booking_amount?: number;
}) {
  const base = Number(input.negotiated_price || input.property_price || 0);
  return (
    base +
    Number(input.brokerage || 0) +
    Number(input.registration_charges || 0) +
    Number(input.stamp_duty || 0) +
    Number(input.maintenance || 0) +
    Number(input.parking_charges || 0) +
    Number(input.legal_charges || 0) +
    Number(input.additional_charges || 0) +
    Number(input.taxes || 0) -
    Number(input.discount || 0)
  );
}

/** Remaining payable after subtracting token and booking advances from consideration total. */
export function calcQuotationPayable(
  total: number,
  token_amount?: number,
  booking_amount?: number,
) {
  return Math.max(0, Number(total || 0) - Number(token_amount || 0) - Number(booking_amount || 0));
}
