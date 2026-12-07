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

export function whatsappLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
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
