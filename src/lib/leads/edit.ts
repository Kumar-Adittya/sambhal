/**
 * Edit a lead's details after it was created (the "Edit details" form on the
 * lead page). Uses the same rules as Add lead (validateLeadInput), the same
 * duplicate check, and writes one timeline entry listing every change.
 *
 * Stage and agent are not edited here: the lead page's Update box owns those.
 */

import { ensureSeeded, sqlOne, withTransaction } from "@/lib/db";
import { recordConsent } from "@/lib/privacy/consent";
import { formatInr } from "@/lib/utils";
import { sourceLabel } from "@/lib/ui-format";
import { cleanMobile, emailKey, phoneKey, validateLeadInput } from "./lead-input";
import {
  findDuplicateLeads,
  linkLeadQuotation,
  resolveListing,
  resolveQuotation,
  type DuplicateMatch,
} from "./manage";
import { getLeadLinkedQuotation } from "@/lib/queries";

/** Fields the Edit details form can change, with the label shown on the timeline. */
export const EDITABLE_LEAD_FIELDS = [
  ["name", "Name"],
  ["mobile", "Mobile"],
  ["whatsapp_number", "WhatsApp number"],
  ["email", "Email"],
  ["interested_type", "Property type"],
  ["preferred_location", "Location"],
  ["budget_min", "Budget from"],
  ["budget_max", "Budget up to"],
  ["intent", "Looking to"],
  ["source", "Source"],
  ["external_lead_id", "Portal lead ID"],
  ["message", "Notes"],
  ["listing_id", "Property"],
  ["consent", "Agreed to be contacted"],
] as const;

export type EditableLeadField = (typeof EDITABLE_LEAD_FIELDS)[number][0];

export type EditableLead = {
  name: string;
  mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  interested_type: string | null;
  preferred_location: string | null;
  budget_min: number | null;
  budget_max: number | null;
  intent: string | null;
  source: string;
  external_lead_id: string | null;
  message: string | null;
  listing_id: string | null;
  consent: boolean;
};

export type LeadChange = {
  field: EditableLeadField;
  label: string;
  from: string | number | boolean | null;
  to: string | number | boolean | null;
};

function norm(field: EditableLeadField, v: unknown): string | number | boolean | null {
  if (v == null || v === "") return null;
  if (field === "budget_min" || field === "budget_max") return Number(v);
  if (field === "consent") return Boolean(v);
  if (field === "mobile" || field === "whatsapp_number") return cleanMobile(v) || null;
  return String(v);
}

/** List the fields that differ. WhatsApp left empty means "same as mobile". */
export function diffLeadDetails(before: EditableLead, after: EditableLead): LeadChange[] {
  const b = { ...before, whatsapp_number: before.whatsapp_number || before.mobile };
  const a = { ...after, whatsapp_number: after.whatsapp_number || after.mobile };
  const out: LeadChange[] = [];
  for (const [field, label] of EDITABLE_LEAD_FIELDS) {
    const from = norm(field, b[field]);
    const to = norm(field, a[field]);
    if (from !== to) out.push({ field, label, from, to });
  }
  return out;
}

/** "Budget from: ₹80,00,000 → ₹90,00,000" — plain words for the timeline. */
export function describeChange(c: LeadChange, names: { listing?: Record<string, string> } = {}) {
  const show = (v: LeadChange["from"]) => {
    if (v == null) return "empty";
    if (c.field === "budget_min" || c.field === "budget_max") return formatInr(Number(v));
    if (c.field === "consent") return v ? "yes" : "no";
    if (c.field === "source") return sourceLabel(String(v));
    if (c.field === "intent") return String(v).charAt(0).toUpperCase() + String(v).slice(1);
    if (c.field === "listing_id") return names.listing?.[String(v)] || "a property";
    if (c.field === "message") {
      const s = String(v);
      return s.length > 60 ? `"${s.slice(0, 57)}…"` : `"${s}"`;
    }
    return String(v);
  };
  return `${c.label}: ${show(c.from)} → ${show(c.to)}`;
}

export type UpdateLeadResult =
  | { ok: true; changes: LeadChange[]; quotationChanged?: boolean }
  | { ok: false; status: 400; errors: Record<string, string> }
  | { ok: false; status: 404 | 409; error: "not_found" | "merged" }
  | { ok: false; status: 409; error: "possible_duplicate"; duplicates: DuplicateMatch[] };

type LeadRow = EditableLead & {
  id: string;
  status: string;
  merged_into_id: string | null;
  brand_id: string | null;
  project_id: string | null;
};

export async function updateLeadDetails(input: {
  accountId: string;
  leadId: string;
  raw: Record<string, unknown>;
  actor: { id: string | null; name: string | null };
  allowDuplicate?: boolean;
}): Promise<UpdateLeadResult> {
  await ensureSeeded();
  const lead = await sqlOne<LeadRow>(
    `select id, name, mobile, whatsapp_number, email, interested_type, preferred_location,
            budget_min, budget_max, intent, source, external_lead_id, message, listing_id,
            consent, status, merged_into_id, brand_id, project_id
     from leads where account_id=$1 and id=$2`,
    [input.accountId, input.leadId],
  );
  if (!lead) return { ok: false, status: 404, error: "not_found" };
  if (lead.merged_into_id) return { ok: false, status: 409, error: "merged" };

  // Stage is not part of this form; pass the current one so it never resets.
  const checked = validateLeadInput({ ...input.raw, status: lead.status }, { defaultSource: lead.source });
  const errors: Record<string, string> = { ...(checked.ok ? {} : checked.errors) };
  delete errors.status;

  const wantListing = input.raw.listing_id ? String(input.raw.listing_id) : null;
  const listing = await resolveListing(input.accountId, wantListing);
  if (wantListing && !listing) errors.listing_id = "This property was not found in your inventory";

  const wantQuotation =
    input.raw.quotation_id === null || input.raw.quotation_id === ""
      ? null
      : input.raw.quotation_id
        ? String(input.raw.quotation_id)
        : undefined;
  const quotation =
    wantQuotation === undefined ? undefined : await resolveQuotation(input.accountId, wantQuotation);
  if (wantQuotation && !quotation) errors.quotation_id = "This quotation was not found";

  if (!checked.ok || Object.keys(errors).length > 0) return { ok: false, status: 400, errors };
  const v = checked.value;

  const currentLinked = await getLeadLinkedQuotation(input.accountId, lead.id);
  const nextQuotationId =
    wantQuotation === undefined ? currentLinked?.id ?? null : quotation?.id ?? null;
  const quotationChanged = (currentLinked?.id ?? null) !== nextQuotationId;

  const next: EditableLead = {
    name: v.name,
    mobile: v.mobile,
    whatsapp_number: v.whatsapp_number,
    email: v.email,
    interested_type: v.interested_type,
    preferred_location: v.preferred_location,
    budget_min: v.budget_min,
    budget_max: v.budget_max,
    intent: v.intent,
    source: v.source,
    external_lead_id: v.external_lead_id,
    message: v.message,
    listing_id: listing?.id ?? null,
    consent: v.consent,
  };
  const changes = diffLeadDetails(lead, next);
  if (changes.length === 0 && !quotationChanged) return { ok: true, changes, quotationChanged: false };

  // Only check the contact keys that changed: duplicates that already existed
  // are shown on the lead page and must not block other fixes.
  if (!input.allowDuplicate) {
    const keys = {
      mobile: phoneKey(next.mobile) !== phoneKey(lead.mobile) ? next.mobile : null,
      email: emailKey(next.email) !== emailKey(lead.email) ? next.email : null,
      external_lead_id:
        (next.external_lead_id || null) !== (lead.external_lead_id || null) ? next.external_lead_id : null,
    };
    const duplicates = await findDuplicateLeads(input.accountId, keys, lead.id);
    if (duplicates.length > 0) return { ok: false, status: 409, error: "possible_duplicate", duplicates };
  }

  const listingChanged = changes.some((c) => c.field === "listing_id");
  const titles: Record<string, string> = {};
  if (listingChanged) {
    for (const lid of [lead.listing_id, next.listing_id]) {
      if (!lid) continue;
      const row = await sqlOne<{ title: string; property_code: string | null }>(
        `select title, property_code from listings where id=$1 and account_id=$2`,
        [lid, input.accountId],
      );
      if (row) titles[lid] = row.property_code ? `${row.property_code} · ${row.title}` : row.title;
    }
  }

  const lines = changes.map((c) => describeChange(c, { listing: titles }));
  if (quotationChanged) {
    const fromLabel = currentLinked?.quotation_number || "empty";
    const toLabel = quotation?.quotation_number || (nextQuotationId ? "a quotation" : "empty");
    lines.push(`Quotation: ${fromLabel} → ${toLabel}`);
  }
  const body = [input.actor.name ? `Changed by ${input.actor.name}` : null, ...lines].filter(Boolean).join("\n");

  await withTransaction(async (tx) => {
    if (changes.length > 0) {
      await tx.sql(
        `update leads set
           name=$3, mobile=$4, whatsapp_number=$5, email=$6, interested_type=$7,
           preferred_location=$8, budget_min=$9, budget_max=$10, intent=$11, source=$12,
           source_channel = case when source is distinct from $12 then $12 else source_channel end,
           external_lead_id=$13, message=$14, listing_id=$15, consent=$16,
           brand_id = case when $17::boolean then coalesce($18::uuid, brand_id) else brand_id end,
           project_id = case when $17::boolean and $15::uuid is not null then $19::uuid else project_id end,
           updated_at = now()
         where account_id=$1 and id=$2`,
        [
          input.accountId,
          lead.id,
          next.name,
          next.mobile,
          next.whatsapp_number ?? next.mobile,
          next.email,
          next.interested_type,
          next.preferred_location,
          next.budget_min,
          next.budget_max,
          next.intent,
          next.source,
          next.external_lead_id,
          next.message,
          next.listing_id,
          next.consent,
          listingChanged,
          listing?.brand_id ?? null,
          listing?.project_id ?? null,
        ],
      );
    }
    await tx.sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'details_edited',$3,$4::jsonb)`,
      [
        input.accountId,
        lead.id,
        body,
        JSON.stringify({
          actor_user_id: input.actor.id,
          changes,
          quotation_id: nextQuotationId,
          duplicate_override: Boolean(input.allowDuplicate),
        }),
      ],
    );
  });

  if (quotationChanged) {
    await linkLeadQuotation({
      accountId: input.accountId,
      leadId: lead.id,
      quotationId: nextQuotationId,
      previousQuotationId: currentLinked?.id ?? null,
    });
  }

  // A new number, or consent ticked now, gets its own consent record.
  const consentNow = next.consent && (!lead.consent || phoneKey(next.mobile) !== phoneKey(lead.mobile));
  if (consentNow) {
    await recordConsent({
      accountId: input.accountId,
      leadId: lead.id,
      mobile: next.mobile,
      email: next.email,
      purpose: "property_enquiry",
      channel: "manual",
      granted: true,
      source: "manual_entry",
      actorUserId: input.actor.id,
    }).catch(() => null);
  }

  return { ok: true, changes, quotationChanged };
}
