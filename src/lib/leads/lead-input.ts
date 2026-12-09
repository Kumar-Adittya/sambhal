/**
 * Shared rules for creating a lead by hand or from a CSV file.
 *
 * Pure module (no DB, no Node APIs) so the Add lead form, the CSV preview and
 * the server all run the exact same checks.
 *
 * Source of truth for required fields: the existing lead create endpoint
 * (POST /api/leads) and the `leads` table. The table requires `name` and
 * `mobile` (NOT NULL); the endpoint rejects a lead without a name, without a
 * mobile of at least 10 digits, or without consent. Everything else is optional.
 */

import { V1_LEAD_STATUSES, normalizeLeadSource } from "@/lib/crm/lead-statuses";

export const LEAD_INTENTS = ["buy", "rent", "lease", "sell"] as const;

export type LeadFieldKey =
  | "name"
  | "mobile"
  | "email"
  | "whatsapp_number"
  | "interested_type"
  | "preferred_location"
  | "budget_min"
  | "budget_max"
  | "intent"
  | "status"
  | "source"
  | "external_lead_id"
  | "message"
  | "consent";

/** CSV columns, in the order used by the sample file. */
export const CSV_COLUMNS: {
  key: string;
  label: string;
  required: boolean;
  example: string;
  help: string;
}[] = [
  { key: "name", label: "Name", required: true, example: "Ravi Sharma", help: "Customer's full name" },
  { key: "mobile", label: "Mobile", required: true, example: "+91 00000 10001", help: "At least 10 digits" },
  { key: "email", label: "Email", required: false, example: "ravi@example.com", help: "" },
  { key: "whatsapp_number", label: "WhatsApp number", required: false, example: "", help: "Leave empty if same as mobile" },
  { key: "interested_type", label: "Property type", required: false, example: "3 BHK flat", help: "" },
  { key: "preferred_location", label: "Location", required: false, example: "Sector 54", help: "" },
  { key: "budget_min", label: "Budget from", required: false, example: "80 lakh", help: "Number, or with lakh / cr" },
  { key: "budget_max", label: "Budget up to", required: false, example: "1.2 cr", help: "Number, or with lakh / cr" },
  { key: "intent", label: "Looking to", required: false, example: "buy", help: "buy, rent, lease or sell" },
  { key: "status", label: "Stage", required: false, example: "new", help: V1_LEAD_STATUSES.join(", ") },
  { key: "source", label: "Source", required: false, example: "manual", help: "Where the lead came from" },
  { key: "external_lead_id", label: "Portal lead ID", required: false, example: "", help: "ID from 99acres, Housing, etc." },
  { key: "property_code", label: "Property code", required: false, example: "", help: "Code of a property in your inventory" },
  { key: "agent_email", label: "Agent email", required: false, example: "", help: "Login email of the agent" },
  { key: "message", label: "Notes", required: false, example: "Wants a park-facing unit", help: "" },
  { key: "consent", label: "Agreed to be contacted", required: false, example: "yes", help: "yes / no. Empty uses the tick box on the import screen" },
];

export type LeadInput = {
  name: string;
  mobile: string;
  email: string | null;
  whatsapp_number: string | null;
  interested_type: string | null;
  preferred_location: string | null;
  budget_min: number | null;
  budget_max: number | null;
  intent: (typeof LEAD_INTENTS)[number] | null;
  status: string;
  source: string;
  external_lead_id: string | null;
  message: string | null;
  consent: boolean;
};

export type LeadValidation =
  | { ok: true; value: LeadInput; errors: Record<string, never> }
  | { ok: false; value: null; errors: Partial<Record<LeadFieldKey, string>> };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Digits only. Kept as entered (with or without country code). */
export function cleanMobile(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

/**
 * Key used to spot the same phone number written differently:
 * "+91 98xxx", "098xxx" and "98xxx" all compare on the last 10 digits.
 */
export function phoneKey(value: unknown) {
  const digits = cleanMobile(value);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function emailKey(value: unknown) {
  const v = String(value ?? "").trim().toLowerCase();
  return v || null;
}

function text(value: unknown, max = 500): string | null {
  const v = String(value ?? "").trim();
  return v ? v.slice(0, max) : null;
}

/** "80 lakh", "1.2 cr", "45,00,000", "75L" → rupees. Returns NaN when unreadable. */
export function parseBudget(value: unknown): number | null {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[₹,\s]/g, "").replace(/^rs\.?/, "");
  if (!raw) return null;
  const m = raw.match(/^(\d+(?:\.\d+)?)(l|lac|lakh|lakhs|cr|crore|crores|k)?$/);
  if (!m) return Number.NaN;
  const n = Number(m[1]);
  const unit = m[2] || "";
  if (unit.startsWith("l")) return Math.round(n * 100_000);
  if (unit.startsWith("c")) return Math.round(n * 10_000_000);
  if (unit === "k") return Math.round(n * 1_000);
  return n;
}

export function parseYesNo(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  const v = String(value ?? "").trim().toLowerCase();
  if (!v) return null;
  if (["yes", "y", "true", "1", "haan", "ha"].includes(v)) return true;
  if (["no", "n", "false", "0", "nahi"].includes(v)) return false;
  return null;
}

/**
 * Validate one lead. `consentDefault` is used when the input leaves consent
 * empty (CSV rows covered by the import-screen tick box).
 */
export function validateLeadInput(
  raw: Record<string, unknown>,
  opts: { consentDefault?: boolean; defaultSource?: string } = {},
): LeadValidation {
  const errors: Partial<Record<LeadFieldKey, string>> = {};

  const name = text(raw.name, 120);
  if (!name) errors.name = "Enter the customer's name";

  const mobile = cleanMobile(raw.mobile);
  if (!mobile) errors.mobile = "Enter a mobile number";
  else if (mobile.length < 10) errors.mobile = "Mobile number needs at least 10 digits";
  else if (mobile.length > 13) errors.mobile = "Mobile number has too many digits";

  const whatsappRaw = cleanMobile(raw.whatsapp_number);
  if (whatsappRaw && (whatsappRaw.length < 10 || whatsappRaw.length > 13)) {
    errors.whatsapp_number = "WhatsApp number needs 10 to 13 digits";
  }

  const email = text(raw.email, 200);
  if (email && !EMAIL_RE.test(email)) errors.email = "Email doesn't look right";

  const budgetMin = parseBudget(raw.budget_min);
  const budgetMax = parseBudget(raw.budget_max);
  if (Number.isNaN(budgetMin) || (budgetMin != null && budgetMin < 0)) {
    errors.budget_min = "Write budget as a number, e.g. 80 lakh or 8000000";
  }
  if (Number.isNaN(budgetMax) || (budgetMax != null && budgetMax < 0)) {
    errors.budget_max = "Write budget as a number, e.g. 1.2 cr or 12000000";
  }
  if (
    budgetMin != null &&
    budgetMax != null &&
    !Number.isNaN(budgetMin) &&
    !Number.isNaN(budgetMax) &&
    budgetMin > budgetMax
  ) {
    errors.budget_max = "'Budget up to' must be more than 'Budget from'";
  }

  const intentRaw = text(raw.intent, 20)?.toLowerCase() ?? null;
  if (intentRaw && !(LEAD_INTENTS as readonly string[]).includes(intentRaw)) {
    errors.intent = "Use buy, rent, lease or sell";
  }

  const statusRaw = text(raw.status, 40)?.toLowerCase().replace(/[\s-]+/g, "_") ?? null;
  if (statusRaw && !(V1_LEAD_STATUSES as readonly string[]).includes(statusRaw)) {
    errors.status = `Unknown stage. Use one of: ${V1_LEAD_STATUSES.join(", ")}`;
  }

  const consentParsed = parseYesNo(raw.consent);
  if (String(raw.consent ?? "").trim() !== "" && consentParsed === null && typeof raw.consent !== "boolean") {
    errors.consent = "Write yes or no";
  }
  const consent = consentParsed ?? Boolean(opts.consentDefault);
  if (!errors.consent && !consent) {
    errors.consent = "The customer must agree to be contacted";
  }

  if (Object.keys(errors).length > 0) return { ok: false, value: null, errors };

  return {
    ok: true,
    errors: {},
    value: {
      name: name!,
      mobile,
      email: email ? email.toLowerCase() : null,
      whatsapp_number: whatsappRaw || null,
      interested_type: text(raw.interested_type, 80),
      preferred_location: text(raw.preferred_location, 120),
      budget_min: budgetMin,
      budget_max: budgetMax,
      intent: (intentRaw as LeadInput["intent"]) ?? null,
      status: statusRaw || "new",
      source: normalizeLeadSource(text(raw.source, 40) || opts.defaultSource || "manual"),
      external_lead_id: text(raw.external_lead_id, 120),
      message: text(raw.message, 2000),
      consent,
    },
  };
}
