import { formatInr } from "@/lib/utils";
import { inrCompact } from "@/lib/ui-format";

/** Rent and lease prices are monthly amounts; sale prices are totals. */
export function isMonthly(listingType: string | null | undefined) {
  return listingType === "rent" || listingType === "lease";
}

/**
 * Display-only price. Sale: ₹1.32 Cr / ₹85 L. Rent: ₹78,000/month.
 * Stored numbers are never changed; use `exactPrice` where the full amount matters.
 */
export function listingPrice(price: number | string | null | undefined, listingType: string | null | undefined) {
  const n = Number(price);
  if (price == null || Number.isNaN(n) || n <= 0) return "Price not set";
  return isMonthly(listingType) ? `${formatInr(n)}/month` : inrCompact(n);
}

/** Full amount with Indian digit grouping, e.g. ₹1,32,00,000. */
export function exactPrice(price: number | string | null | undefined, listingType?: string | null) {
  const n = Number(price);
  if (price == null || Number.isNaN(n) || n <= 0) return "Price not set";
  return `${formatInr(n)}${isMonthly(listingType) ? "/month" : ""}`;
}

export const INTENT_LABEL: Record<string, string> = {
  sell: "For sale",
  buy: "For sale",
  rent: "For rent",
  lease: "For lease",
};

export const AVAILABILITY_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "ready_to_move", label: "Ready to move" },
  { value: "under_construction", label: "Under construction" },
  { value: "sold", label: "Sold" },
  { value: "rented", label: "Rented" },
  { value: "unpublished", label: "Unpublished" },
] as const;

export function availabilityLabel(value: string | null | undefined) {
  if (!value) return "—";
  return (
    AVAILABILITY_OPTIONS.find((o) => o.value === value)?.label ??
    value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ")
  );
}

/** Restrained tones: green for sellable, neutral for closed, amber for not-yet-ready. */
export function availabilityTone(value: string | null | undefined) {
  if (value === "available" || value === "ready_to_move") return "success";
  if (value === "under_construction") return "warning";
  return "default";
}

export function sourceTag(source: string | null | undefined) {
  if (source === "sheet") return "Google Sheet";
  if (source === "csv") return "CSV import";
  if (source === "manual") return "Added by hand";
  return source ? source.charAt(0).toUpperCase() + source.slice(1) : "—";
}
