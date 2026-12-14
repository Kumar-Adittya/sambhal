/**
 * Lead management: manual create, CSV import, duplicates + merge, archive.
 * All functions are tenant-scoped by accountId; callers do the auth check.
 */

import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import {
  ARCHIVE_AFTER_DAYS,
  LOST_STATUSES,
  V1_LEAD_STATUSES,
  isLostStatus,
} from "@/lib/crm/lead-statuses";
import { getDefaultBrand } from "@/lib/brands";
import { recordConsent, type ConsentChannel } from "@/lib/privacy/consent";
import { checkHeaders, MAX_IMPORT_ROWS, parseCsv } from "./csv";
import {
  emailKey,
  phoneKey,
  validateLeadInput,
  type LeadInput,
} from "./lead-input";

type Sql = typeof sql;
type SqlOne = typeof sqlOne;
type Tx = { sql: Sql; sqlOne: SqlOne };

/* ------------------------------------------------------------------ */
/* Duplicates                                                          */
/* ------------------------------------------------------------------ */

export type DuplicateReason = "phone" | "email" | "external_id";

export type DuplicateMatch = {
  id: string;
  name: string;
  mobile: string;
  email: string | null;
  status: string;
  external_lead_id: string | null;
  assignee_name: string | null;
  property_code: string | null;
  archived_at: string | null;
  created_at: string;
  reasons: DuplicateReason[];
};

/** Likely duplicates for a phone / email / portal lead id. Merged-away rows are ignored. */
export async function findDuplicateLeads(
  accountId: string,
  keys: { mobile?: string | null; email?: string | null; external_lead_id?: string | null },
  excludeId?: string | null,
): Promise<DuplicateMatch[]> {
  await ensureSeeded();
  const phone = keys.mobile ? phoneKey(keys.mobile) : null;
  const email = emailKey(keys.email);
  const ext = keys.external_lead_id?.trim() || null;
  if (!phone && !email && !ext) return [];
  const rows = await sql<
    Omit<DuplicateMatch, "reasons"> & { m_phone: boolean; m_email: boolean; m_ext: boolean }
  >(
    `select l.id, l.name, l.mobile, l.email, l.status, l.external_lead_id, l.archived_at, l.created_at,
            u.name as assignee_name, li.property_code,
            ($2::text is not null and length($2::text) >= 10
              and right(regexp_replace(l.mobile, '\\D', '', 'g'), 10) = $2::text) as m_phone,
            ($3::text is not null and lower(coalesce(l.email, '')) = $3::text) as m_email,
            ($4::text is not null and l.external_lead_id = $4::text) as m_ext
     from leads l
     left join portal_users u on u.id = l.assigned_to_user_id
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where l.account_id = $1
       and l.merged_into_id is null
       and ($5::uuid is null or l.id <> $5::uuid)
       and (
         ($2::text is not null and length($2::text) >= 10
           and right(regexp_replace(l.mobile, '\\D', '', 'g'), 10) = $2::text)
         or ($3::text is not null and lower(coalesce(l.email, '')) = $3::text)
         or ($4::text is not null and l.external_lead_id = $4::text)
       )
     order by l.archived_at nulls first, l.created_at desc
     limit 10`,
    [accountId, phone, email, ext, excludeId ?? null],
  );
  return rows.map(({ m_phone, m_email, m_ext, ...r }) => ({
    ...r,
    reasons: [
      ...(m_phone ? (["phone"] as const) : []),
      ...(m_email ? (["email"] as const) : []),
      ...(m_ext ? (["external_id"] as const) : []),
    ],
  }));
}

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */

export async function resolveListing(accountId: string, listingId: string | null | undefined) {
  if (!listingId) return null;
  return sqlOne<{ id: string; brand_id: string | null; project_id: string | null }>(
    `select id, brand_id, project_id from listings where id::text = $1 and account_id = $2`,
    [String(listingId), accountId],
  );
}

export async function resolveAgent(accountId: string, agentId: string | null | undefined) {
  if (!agentId) return null;
  return sqlOne<{ id: string; name: string }>(
    `select id, name from portal_users where id::text = $1 and account_id = $2 and active = true`,
    [String(agentId), accountId],
  );
}

export async function resolveQuotation(accountId: string, quotationId: string | null | undefined) {
  if (!quotationId) return null;
  return sqlOne<{
    id: string;
    quotation_number: string;
    lead_id: string | null;
  }>(
    `select id, quotation_number, lead_id from quotations where id::text = $1 and account_id = $2`,
    [String(quotationId), accountId],
  );
}

/**
 * Set the lead's primary linked quotation (quotations.lead_id).
 * Clears lead_id on the previous primary when it differs.
 */
export async function linkLeadQuotation(input: {
  accountId: string;
  leadId: string;
  quotationId: string | null;
  previousQuotationId?: string | null;
}) {
  const nextId = input.quotationId || null;
  const prevId = input.previousQuotationId || null;
  if (prevId && prevId !== nextId) {
    await sql(
      `update quotations set lead_id = null, updated_at = now()
       where account_id=$1 and id=$2 and lead_id=$3`,
      [input.accountId, prevId, input.leadId],
    );
  }
  if (nextId) {
    await sql(
      `update quotations set lead_id=$3, updated_at=now()
       where account_id=$1 and id=$2`,
      [input.accountId, nextId, input.leadId],
    );
  }
}

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

type InsertExtras = {
  listingId: string | null;
  brandId: string | null;
  projectId: string | null;
  assignedToUserId: string | null;
  activityBody: string;
  activityMeta?: Record<string, unknown>;
};

async function insertLead(tx: Tx, accountId: string, v: LeadInput, x: InsertExtras) {
  const lead = await tx.sqlOne<{ id: string }>(
    `insert into leads (
       account_id, name, mobile, whatsapp_number, email, interested_type, preferred_location,
       budget_min, budget_max, intent, message, listing_id, source, source_channel, status,
       priority, consent, whatsapp_consent, external_lead_id, brand_id, project_id, assigned_to_user_id
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14,'medium',$15,false,$16,$17,$18,$19)
     returning id`,
    [
      accountId,
      v.name,
      v.mobile,
      v.whatsapp_number ?? v.mobile,
      v.email,
      v.interested_type,
      v.preferred_location,
      v.budget_min,
      v.budget_max,
      v.intent,
      v.message,
      x.listingId,
      v.source,
      v.status,
      v.consent,
      v.external_lead_id,
      x.brandId,
      x.projectId,
      x.assignedToUserId,
    ],
  );
  if (!lead) throw new Error("lead_insert_failed");
  await tx.sql(
    `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
     values ($1,$2,'created',$3,$4::jsonb)`,
    [accountId, lead.id, x.activityBody, JSON.stringify(x.activityMeta || {})],
  );
  if (x.assignedToUserId) {
    await tx.sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'assignment','Assigned when the lead was added',$3::jsonb)`,
      [accountId, lead.id, JSON.stringify({ assigned_to_user_id: x.assignedToUserId, strategy: "manual" })],
    );
  }
  return lead.id;
}

function consentChannel(source: string): ConsentChannel {
  if (source === "whatsapp") return "whatsapp";
  if (source === "meta_ads") return "meta_ads";
  if (source === "website") return "website";
  return "manual";
}

export type CreateLeadResult =
  | { ok: true; id: string }
  | { ok: false; status: 400; errors: Record<string, string> }
  | { ok: false; status: 409; duplicates: DuplicateMatch[] };

/**
 * Create one lead from the Add lead form. Runs the shared validation, checks
 * the property / agent belong to this account, and stops with the matches if
 * a likely duplicate exists (unless the user chose "Add anyway").
 */
export async function createManualLead(input: {
  accountId: string;
  raw: Record<string, unknown>;
  actor: { id: string | null; name: string | null };
  allowDuplicate?: boolean;
}): Promise<CreateLeadResult> {
  await ensureSeeded();
  const checked = validateLeadInput(input.raw, { defaultSource: "manual" });
  const errors: Record<string, string> = { ...(checked.ok ? {} : checked.errors) };

  const listing = await resolveListing(input.accountId, input.raw.listing_id as string | null);
  if (input.raw.listing_id && !listing) errors.listing_id = "This property was not found in your inventory";
  const agent = await resolveAgent(input.accountId, input.raw.assigned_to_user_id as string | null);
  if (input.raw.assigned_to_user_id && !agent) errors.assigned_to_user_id = "Pick an active agent";
  const wantQuotation = input.raw.quotation_id ? String(input.raw.quotation_id) : null;
  const quotation = await resolveQuotation(input.accountId, wantQuotation);
  if (wantQuotation && !quotation) errors.quotation_id = "This quotation was not found";

  if (!checked.ok || Object.keys(errors).length > 0) return { ok: false, status: 400, errors };
  const v = checked.value;

  if (!input.allowDuplicate) {
    const duplicates = await findDuplicateLeads(input.accountId, v);
    if (duplicates.length > 0) return { ok: false, status: 409, duplicates };
  }

  const brandId =
    listing?.brand_id ?? (await getDefaultBrand(input.accountId).catch(() => null))?.id ?? null;

  const id = await withTransaction((tx) =>
    insertLead(tx, input.accountId, v, {
      listingId: listing?.id ?? null,
      brandId,
      projectId: listing?.project_id ?? null,
      assignedToUserId: agent?.id ?? null,
      activityBody: `Added by hand${input.actor.name ? ` by ${input.actor.name}` : ""}`,
      activityMeta: { via: "manual_form", actor_user_id: input.actor.id, duplicate_override: Boolean(input.allowDuplicate) },
    }),
  );

  if (quotation?.id) {
    await linkLeadQuotation({
      accountId: input.accountId,
      leadId: id,
      quotationId: quotation.id,
    });
  }

  if (agent?.id) {
    try {
      const { notifyLeadAssigned } = await import("@/lib/notifications");
      await notifyLeadAssigned({
        accountId: input.accountId,
        userId: agent.id,
        leadId: id,
        leadName: v.name,
      });
    } catch {
      /* never block lead create */
    }
  }

  await recordConsent({
    accountId: input.accountId,
    leadId: id,
    mobile: v.mobile,
    email: v.email,
    purpose: "property_enquiry",
    channel: consentChannel(v.source),
    granted: true,
    source: "manual_entry",
    actorUserId: input.actor.id,
  }).catch(() => null);

  return { ok: true, id };
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

export type ImportRowResult = {
  row: number; // 1-based line number in the file, header = line 1
  name: string;
  mobile: string;
  status: "valid" | "invalid" | "duplicate";
  errors: string[];
  duplicateOf?: { id: string; name: string; inFile?: boolean; reasons: DuplicateReason[] };
};

export type ImportPreview = {
  ok: boolean;
  fileError?: string;
  headers?: { missingRequired: string[]; unknown: string[]; duplicated: string[] };
  rows: ImportRowResult[];
  summary: { total: number; valid: number; invalid: number; duplicate: number };
};

type PreparedRow = ImportRowResult & {
  value?: LeadInput;
  listingId?: string | null;
  brandId?: string | null;
  projectId?: string | null;
  agentId?: string | null;
};

async function prepareImport(
  accountId: string,
  csvText: string,
  opts: { consentConfirmed: boolean },
): Promise<{ preview: ImportPreview; prepared: PreparedRow[] }> {
  await ensureSeeded();
  const empty = { total: 0, valid: 0, invalid: 0, duplicate: 0 };
  const table = parseCsv(csvText || "");
  if (table.length === 0) {
    return { preview: { ok: false, fileError: "The file is empty.", rows: [], summary: empty }, prepared: [] };
  }
  const header = checkHeaders(table[0]!);
  const headerInfo = {
    missingRequired: header.missingRequired,
    unknown: header.unknown,
    duplicated: header.duplicated,
  };
  if (header.missingRequired.length > 0 || header.duplicated.length > 0) {
    const parts = [];
    if (header.missingRequired.length) parts.push(`Missing required column: ${header.missingRequired.join(", ")}`);
    if (header.duplicated.length) parts.push(`Column appears twice: ${header.duplicated.join(", ")}`);
    return {
      preview: { ok: false, fileError: parts.join(". "), headers: headerInfo, rows: [], summary: empty },
      prepared: [],
    };
  }
  const body = table.slice(1);
  if (body.length === 0) {
    return {
      preview: { ok: false, fileError: "The file has a header row but no leads.", headers: headerInfo, rows: [], summary: empty },
      prepared: [],
    };
  }
  if (body.length > MAX_IMPORT_ROWS) {
    return {
      preview: {
        ok: false,
        fileError: `The file has ${body.length} leads. Import up to ${MAX_IMPORT_ROWS} at a time.`,
        headers: headerInfo,
        rows: [],
        summary: empty,
      },
      prepared: [],
    };
  }

  // Lookups for this account, loaded once.
  const [listings, agents, existing] = await Promise.all([
    sql<{ id: string; property_code: string | null; brand_id: string | null; project_id: string | null }>(
      `select id, property_code, brand_id, project_id from listings where account_id=$1`,
      [accountId],
    ),
    sql<{ id: string; email: string }>(
      `select id, lower(email) as email from portal_users where account_id=$1 and active=true`,
      [accountId],
    ),
    sql<{ id: string; name: string; mobile: string; email: string | null; external_lead_id: string | null }>(
      `select id, name, mobile, email, external_lead_id from leads
       where account_id=$1 and merged_into_id is null`,
      [accountId],
    ),
  ]);
  const listingByCode = new Map(
    listings.filter((l) => l.property_code).map((l) => [l.property_code!.trim().toLowerCase(), l]),
  );
  const agentByEmail = new Map(agents.map((a) => [a.email, a.id]));
  const byPhone = new Map<string, { id: string; name: string }>();
  const byEmail = new Map<string, { id: string; name: string }>();
  const byExt = new Map<string, { id: string; name: string }>();
  for (const l of existing) {
    const p = phoneKey(l.mobile);
    if (p.length >= 10 && !byPhone.has(p)) byPhone.set(p, l);
    const e = emailKey(l.email);
    if (e && !byEmail.has(e)) byEmail.set(e, l);
    if (l.external_lead_id && !byExt.has(l.external_lead_id)) byExt.set(l.external_lead_id, l);
  }
  const filePhone = new Map<string, number>();
  const fileEmail = new Map<string, number>();
  const fileExt = new Map<string, number>();

  const prepared: PreparedRow[] = body.map((cells, i) => {
    const line = i + 2;
    const raw: Record<string, string> = {};
    header.columns.forEach((col, ci) => {
      if (col) raw[col] = (cells[ci] ?? "").trim();
    });
    const checked = validateLeadInput(raw, { consentDefault: opts.consentConfirmed, defaultSource: "manual" });
    const errors: string[] = checked.ok ? [] : Object.values(checked.errors).filter(Boolean) as string[];
    if (!checked.ok && checked.errors.consent && !opts.consentConfirmed && !raw.consent) {
      // Clearer message for the common case: no consent column and box not ticked.
      errors.splice(errors.indexOf(checked.errors.consent), 1, "No consent: tick the box on the import screen or add a consent column");
    }

    let listing: (typeof listings)[number] | undefined;
    if (raw.property_code) {
      listing = listingByCode.get(raw.property_code.toLowerCase());
      if (!listing) errors.push(`Property code "${raw.property_code}" is not in your inventory`);
    }
    let agentId: string | null = null;
    if (raw.agent_email) {
      agentId = agentByEmail.get(raw.agent_email.toLowerCase()) ?? null;
      if (!agentId) errors.push(`No active agent with email ${raw.agent_email}`);
    }

    const base: PreparedRow = {
      row: line,
      name: raw.name || "",
      mobile: raw.mobile || "",
      status: "valid",
      errors,
    };
    if (errors.length > 0 || !checked.ok) return { ...base, status: "invalid" };

    const v = checked.value;
    const p = phoneKey(v.mobile);
    const e = emailKey(v.email);
    const x = v.external_lead_id;

    // Duplicate of a lead already in Sambhaal?
    const reasons: DuplicateReason[] = [];
    let match: { id: string; name: string } | undefined;
    if (byPhone.has(p)) { match = byPhone.get(p); reasons.push("phone"); }
    if (e && byEmail.has(e)) { match ??= byEmail.get(e); reasons.push("email"); }
    if (x && byExt.has(x)) { match ??= byExt.get(x); reasons.push("external_id"); }

    // Duplicate of an earlier row in the same file?
    let inFileRow: number | undefined;
    const fileReasons: DuplicateReason[] = [];
    if (filePhone.has(p)) { inFileRow = filePhone.get(p); fileReasons.push("phone"); }
    if (e && fileEmail.has(e)) { inFileRow ??= fileEmail.get(e); fileReasons.push("email"); }
    if (x && fileExt.has(x)) { inFileRow ??= fileExt.get(x); fileReasons.push("external_id"); }
    if (!filePhone.has(p)) filePhone.set(p, line);
    if (e && !fileEmail.has(e)) fileEmail.set(e, line);
    if (x && !fileExt.has(x)) fileExt.set(x, line);

    const out: PreparedRow = {
      ...base,
      name: v.name,
      mobile: v.mobile,
      value: v,
      listingId: listing?.id ?? null,
      brandId: listing?.brand_id ?? null,
      projectId: listing?.project_id ?? null,
      agentId,
    };
    if (match) {
      return { ...out, status: "duplicate", duplicateOf: { id: match.id, name: match.name, reasons } };
    }
    if (inFileRow) {
      return {
        ...out,
        status: "duplicate",
        duplicateOf: { id: "", name: `row ${inFileRow} in this file`, inFile: true, reasons: fileReasons },
      };
    }
    return out;
  });

  const summary = {
    total: prepared.length,
    valid: prepared.filter((r) => r.status === "valid").length,
    invalid: prepared.filter((r) => r.status === "invalid").length,
    duplicate: prepared.filter((r) => r.status === "duplicate").length,
  };
  const rows = prepared.map(({ row, name, mobile, status, errors, duplicateOf }) => ({
    row,
    name,
    mobile,
    status,
    errors,
    ...(duplicateOf ? { duplicateOf } : {}),
  }));
  return { preview: { ok: true, headers: headerInfo, rows, summary }, prepared };
}

export async function previewLeadImport(accountId: string, csvText: string, opts: { consentConfirmed: boolean }) {
  return (await prepareImport(accountId, csvText, opts)).preview;
}

export type ImportCommitResult =
  | { ok: false; error: string; preview?: ImportPreview }
  | {
      ok: true;
      imported: number;
      skippedInvalid: number;
      skippedDuplicates: number;
      importedDuplicates: number;
      leadIds: string[];
    };

/**
 * Import the file. Re-validates on the server (never trusts the preview).
 * All chosen rows go in one transaction: either every one is saved or none is.
 * Invalid rows are never imported; duplicates only when includeDuplicates is set.
 */
export async function commitLeadImport(input: {
  accountId: string;
  csvText: string;
  consentConfirmed: boolean;
  includeDuplicates: boolean;
  actor: { id: string | null; name: string | null };
  fileName?: string | null;
}): Promise<ImportCommitResult> {
  const { preview, prepared } = await prepareImport(input.accountId, input.csvText, {
    consentConfirmed: input.consentConfirmed,
  });
  if (!preview.ok) return { ok: false, error: preview.fileError || "Could not read the file", preview };

  const chosen = prepared.filter(
    (r) => r.value && (r.status === "valid" || (input.includeDuplicates && r.status === "duplicate")),
  );
  if (chosen.length === 0) return { ok: false, error: "No rows to import", preview };

  const batchId = `import_${Date.now().toString(36)}`;
  const defaultBrandId = (await getDefaultBrand(input.accountId).catch(() => null))?.id ?? null;
  const leadIds = await withTransaction(async (tx) => {
    const ids: string[] = [];
    for (const r of chosen) {
      ids.push(
        await insertLead(tx, input.accountId, r.value!, {
          listingId: r.listingId ?? null,
          brandId: r.brandId ?? defaultBrandId,
          projectId: r.projectId ?? null,
          assignedToUserId: r.agentId ?? null,
          activityBody: `Imported from CSV${input.fileName ? ` (${input.fileName.slice(0, 80)})` : ""}, row ${r.row}`,
          activityMeta: {
            via: "csv_import",
            batch_id: batchId,
            row: r.row,
            actor_user_id: input.actor.id,
            ...(r.status === "duplicate" ? { possible_duplicate_of: r.duplicateOf?.id || null } : {}),
          },
        }),
      );
    }
    return ids;
  });

  // Consent records after commit (best effort, same as manual create).
  for (let i = 0; i < chosen.length; i++) {
    const v = chosen[i]!.value!;
    await recordConsent({
      accountId: input.accountId,
      leadId: leadIds[i],
      mobile: v.mobile,
      email: v.email,
      purpose: "property_enquiry",
      channel: consentChannel(v.source),
      granted: true,
      source: "csv_import",
      actorUserId: input.actor.id,
      meta: { batch_id: batchId },
    }).catch(() => null);
  }

  const importedDuplicates = chosen.filter((r) => r.status === "duplicate").length;
  return {
    ok: true,
    imported: leadIds.length,
    skippedInvalid: preview.summary.invalid,
    skippedDuplicates: input.includeDuplicates ? 0 : preview.summary.duplicate,
    importedDuplicates,
    leadIds,
  };
}

/* ------------------------------------------------------------------ */
/* Archive                                                             */
/* ------------------------------------------------------------------ */

/**
 * Archive leads that have sat in Lost / Not Interested for ARCHIVE_AFTER_DAYS,
 * counted from `lost_at` (when they entered that state), not creation date.
 * Idempotent; pass accountId to sweep one tenant only.
 */
export async function archiveStaleLostLeads(opts: { accountId?: string; now?: Date } = {}) {
  await ensureSeeded();
  const now = (opts.now ?? new Date()).toISOString();
  const rows = await sql<{ lead_id: string }>(
    `with archived as (
       update leads set archived_at = $1::timestamptz, archive_reason = 'auto_lost_90d'
       where archived_at is null
         and merged_into_id is null
         and status = any($2::text[])
         and lost_at is not null
         and lost_at <= $1::timestamptz - ($3::int * interval '1 day')
         and ($4::uuid is null or account_id = $4::uuid)
       returning id, account_id, status, lost_at
     )
     insert into lead_activities (account_id, lead_id, activity_type, body, meta)
     select account_id, id, 'archived',
            'Archived automatically: ' || $3::text || ' days in ' ||
              case when status = 'lost' then 'Lost' else 'Not Interested' end,
            jsonb_build_object('reason', 'auto_lost_90d', 'lost_at', lost_at)
     from archived
     returning lead_id`,
    [now, [...LOST_STATUSES], ARCHIVE_AFTER_DAYS, opts.accountId ?? null],
  );
  return { archived: rows.length };
}

export async function reactivateLead(input: {
  accountId: string;
  leadId: string;
  status?: string;
  actor: { id: string | null; name: string | null };
}) {
  await ensureSeeded();
  const status = input.status || "follow_up_required";
  if (!(V1_LEAD_STATUSES as readonly string[]).includes(status) || isLostStatus(status)) {
    return { ok: false as const, status: 400, error: "Pick an open stage to bring the lead back to" };
  }
  const lead = await sqlOne<{ id: string; archived_at: string | null; archive_reason: string | null; merged_into_id: string | null }>(
    `select id, archived_at, archive_reason, merged_into_id from leads where account_id=$1 and id::text=$2`,
    [input.accountId, input.leadId],
  );
  if (!lead) return { ok: false as const, status: 404, error: "Lead not found" };
  if (!lead.archived_at) return { ok: false as const, status: 409, error: "This lead is not archived" };
  if (lead.merged_into_id) {
    return { ok: false as const, status: 409, error: "This lead was merged into another lead. Open that lead instead." };
  }
  await withTransaction(async (tx) => {
    await tx.sql(
      `update leads set archived_at=null, archive_reason=null, status=$3, updated_at=now()
       where account_id=$1 and id=$2`,
      [input.accountId, lead.id, status],
    );
    await tx.sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'reactivated',$3,$4::jsonb)`,
      [
        input.accountId,
        lead.id,
        `Brought back from archive${input.actor.name ? ` by ${input.actor.name}` : ""}`,
        JSON.stringify({ status, actor_user_id: input.actor.id, previous_reason: lead.archive_reason }),
      ],
    );
  });
  return { ok: true as const };
}

/** What a permanent delete would touch, shown in the confirm dialog. */
export async function getLeadDeleteImpact(accountId: string, leadId: string) {
  await ensureSeeded();
  const row = await sqlOne<{
    activities: number;
    visits: number;
    quotations: number;
    callbacks: number;
    conversations: number;
  }>(
    `select
       (select count(*)::int from lead_activities where lead_id=$2) as activities,
       (select count(*)::int from visits where lead_id=$2) as visits,
       (select count(*)::int from quotations where lead_id=$2) as quotations,
       (select count(*)::int from callback_requests where lead_id=$2) as callbacks,
       (select count(*)::int from conversations where lead_id=$2) as conversations
     from leads where account_id=$1 and id=$2`,
    [accountId, leadId],
  );
  return row;
}

/**
 * Permanently delete an archived lead. Only archived leads can be deleted, and
 * the caller must send the lead's name back as confirmation.
 * Activity history is removed with the lead (FK cascade); visits, quotations,
 * callbacks, chats and consent records are kept and simply unlinked (FK set null).
 * A privacy audit entry records who deleted what.
 */
export async function deleteArchivedLead(input: {
  accountId: string;
  leadId: string;
  confirmName: string;
  actor: { id: string | null; name: string | null };
}) {
  await ensureSeeded();
  const lead = await sqlOne<{ id: string; name: string; mobile: string; archived_at: string | null; archive_reason: string | null; merged_into_id: string | null }>(
    `select id, name, mobile, archived_at, archive_reason, merged_into_id from leads where account_id=$1 and id::text=$2`,
    [input.accountId, input.leadId],
  );
  if (!lead) return { ok: false as const, status: 404, error: "Lead not found" };
  if (!lead.archived_at) {
    return { ok: false as const, status: 409, error: "Only archived leads can be deleted permanently" };
  }
  if (input.confirmName.trim().toLowerCase() !== lead.name.trim().toLowerCase()) {
    return { ok: false as const, status: 400, error: "Type the lead's name exactly to confirm" };
  }
  const impact = await getLeadDeleteImpact(input.accountId, lead.id);
  await withTransaction(async (tx) => {
    await tx.sql(
      `insert into privacy_audit_logs (account_id, action, entity_type, entity_id, detail, actor_user_id)
       values ($1,'lead_deleted','lead',$2,$3::jsonb,$4)`,
      [
        input.accountId,
        lead.id,
        JSON.stringify({
          archive_reason: lead.archive_reason,
          merged_into_id: lead.merged_into_id,
          mobile_last4: lead.mobile.slice(-4),
          impact,
        }),
        input.actor.id,
      ],
    );
    await tx.sql(`delete from leads where account_id=$1 and id=$2`, [input.accountId, lead.id]);
  });
  return { ok: true as const, impact };
}

/* ------------------------------------------------------------------ */
/* Merge                                                               */
/* ------------------------------------------------------------------ */

export const MERGE_FIELDS = [
  "name",
  "mobile",
  "whatsapp_number",
  "email",
  "interested_type",
  "preferred_location",
  "budget_min",
  "budget_max",
  "intent",
  "message",
  "listing_id",
  "status",
  "assigned_to_user_id",
  "follow_up_at",
  "external_lead_id",
  "source",
] as const;
export type MergeField = (typeof MERGE_FIELDS)[number];

type LeadRow = Record<MergeField, unknown> & {
  id: string;
  account_id: string;
  archived_at: string | null;
  merged_into_id: string | null;
  duplicate_of: string | null;
};

export type MergeResult =
  | { ok: true; keepId: string; moved: Record<string, number>; skipped: string[] }
  | { ok: false; status: number; error: string };

function emptyish(v: unknown) {
  return v == null || (typeof v === "string" && v.trim() === "");
}

/**
 * Merge `mergeId` into `keepId`.
 * - Field values: the caller picks per field ("keep" or "merge"); fields not
 *   picked keep the kept lead's value, or take the other one if the kept lead's is empty.
 * - Everything linked to the merged lead (notes/activity, visits, quotations,
 *   chats, callbacks, consent, campaign audiences…) moves to the kept lead.
 *   Campaign audience rows that would repeat are dropped, not duplicated.
 * - The merged lead is NOT deleted: it is archived with archive_reason='merged'
 *   and merged_into_id set, and a snapshot of its values is saved in activity.
 */
export async function mergeLeads(input: {
  accountId: string;
  keepId: string;
  mergeId: string;
  choices?: Partial<Record<MergeField, "keep" | "merge">>;
  actor: { id: string | null; name: string | null };
}): Promise<MergeResult> {
  await ensureSeeded();
  if (!input.keepId || !input.mergeId) return { ok: false, status: 400, error: "Pick two leads" };
  if (input.keepId === input.mergeId) {
    return { ok: false, status: 400, error: "A lead can't be merged with itself" };
  }

  return withTransaction(async (tx) => {
    const rows = await tx.sql<LeadRow>(
      `select * from leads where account_id=$1 and id::text = any($2::text[]) for update`,
      [input.accountId, [input.keepId, input.mergeId]],
    );
    const keep = rows.find((r) => r.id === input.keepId);
    const other = rows.find((r) => r.id === input.mergeId);
    if (!keep || !other) return { ok: false as const, status: 404, error: "Lead not found" };
    if (keep.merged_into_id || other.merged_into_id) {
      return { ok: false as const, status: 409, error: "One of these leads was already merged" };
    }
    if (keep.archived_at) {
      return { ok: false as const, status: 409, error: "The lead you keep is archived. Bring it back first." };
    }

    const finalValues: Partial<Record<MergeField, unknown>> = {};
    for (const f of MERGE_FIELDS) {
      const choice = input.choices?.[f];
      if (choice === "merge") finalValues[f] = other[f];
      else if (choice === "keep") finalValues[f] = keep[f];
      else finalValues[f] = emptyish(keep[f]) ? other[f] : keep[f];
    }
    if (emptyish(finalValues.name) || emptyish(finalValues.mobile)) {
      return { ok: false as const, status: 400, error: "Name and mobile can't be empty" };
    }

    await tx.sql(
      `update leads set
         name=$3, mobile=$4, whatsapp_number=$5, email=$6, interested_type=$7, preferred_location=$8,
         budget_min=$9, budget_max=$10, intent=$11, message=$12, listing_id=$13, status=$14,
         assigned_to_user_id=$15, follow_up_at=$16, external_lead_id=$17, source=$18,
         consent = consent or $19, whatsapp_consent = coalesce(whatsapp_consent,false) or coalesce($20,false),
         duplicate_of = case when duplicate_of = $21::uuid then null else duplicate_of end,
         updated_at=now()
       where account_id=$1 and id=$2`,
      [
        input.accountId,
        keep.id,
        ...MERGE_FIELDS.map((f) => finalValues[f] ?? null),
        Boolean((other as Record<string, unknown>).consent),
        (other as Record<string, unknown>).whatsapp_consent ?? false,
        other.id,
      ],
    );

    // Same campaign twice → keep the kept lead's row only.
    await tx.sql(
      `delete from campaign_audience
       where lead_id=$2 and campaign_id in (select campaign_id from campaign_audience where lead_id=$1)`,
      [keep.id, other.id],
    );

    // Move every row that points at the merged lead. Read the FK list from the
    // catalog so new tables are covered without code changes.
    const refs = await tx.sql<{ tbl: string; col: string }>(
      `select c.conrelid::regclass::text as tbl, a.attname as col
       from pg_constraint c
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
       where c.contype='f' and c.confrelid='leads'::regclass and c.conrelid <> 'leads'::regclass
       order by 1`,
    );
    const moved: Record<string, number> = {};
    const skipped: string[] = [];
    for (const r of refs) {
      if (!/^[a-z_][a-z0-9_."]*$/i.test(r.tbl) || !/^[a-z_][a-z0-9_]*$/i.test(r.col)) continue;
      await tx.sql(`savepoint merge_move`);
      try {
        const res = await tx.sql<{ n: number }>(
          `with m as (update ${r.tbl} set "${r.col}"=$1 where "${r.col}"=$2 returning 1)
           select count(*)::int as n from m`,
          [keep.id, other.id],
        );
        await tx.sql(`release savepoint merge_move`);
        if (res[0]?.n) moved[r.tbl] = (moved[r.tbl] ?? 0) + res[0].n;
      } catch {
        // A unique rule blocked the move: leave those rows on the archived lead
        // (nothing is lost) and report it.
        await tx.sql(`rollback to savepoint merge_move`);
        skipped.push(r.tbl);
      }
    }
    await tx.sql(
      `update leads set duplicate_of=$1 where account_id=$3 and duplicate_of=$2 and id<>$1`,
      [keep.id, other.id, input.accountId],
    );

    await tx.sql(
      `update leads set archived_at=now(), archive_reason='merged', merged_into_id=$3,
         duplicate_of=$3, updated_at=now()
       where account_id=$1 and id=$2`,
      [input.accountId, other.id, keep.id],
    );

    const snapshot = Object.fromEntries(MERGE_FIELDS.map((f) => [f, other[f] ?? null]));
    const keptBefore = Object.fromEntries(MERGE_FIELDS.map((f) => [f, keep[f] ?? null]));
    const by = input.actor.name ? ` by ${input.actor.name}` : "";
    const choiceLines = MERGE_FIELDS.filter((f) => {
      const a = keptBefore[f];
      const b = snapshot[f];
      return String(a ?? "") !== String(b ?? "");
    }).map((f) => {
      const took = (input.choices?.[f] || (emptyish(keep[f]) ? "merge" : "keep")) === "merge" ? "duplicate" : "this lead";
      return `• ${f.replaceAll("_", " ")}: kept from ${took}`;
    });
    const movedSummary = Object.entries(moved)
      .map(([tbl, n]) => `${tbl} (${n})`)
      .join(", ");
    const movedLine =
      Object.keys(moved).length > 0
        ? `Moved linked records: ${movedSummary}.`
        : "No extra linked records needed moving.";
    const keepBody = [
      `Merged duplicate "${String(other.name)}" (${String(other.mobile)}) into this lead${by}.`,
      `Duplicates by mobile were combined into one enquiry.`,
      ...(choiceLines.length ? ["Field choices:", ...choiceLines] : []),
      movedLine,
    ].join("\n");
    const otherBody = [
      `Merged into "${String(finalValues.name)}"${by}.`,
      `This enquiry is archived; history now lives on the kept lead.`,
    ].join("\n");
    await tx.sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'merged',$3,$4::jsonb), ($1,$5,'merged',$6,$7::jsonb)`,
      [
        input.accountId,
        keep.id,
        keepBody,
        JSON.stringify({
          merged_lead_id: other.id,
          merged_values: snapshot,
          kept_values_before: keptBefore,
          choices: input.choices || {},
          moved,
          skipped,
          actor_user_id: input.actor.id,
        }),
        other.id,
        otherBody,
        JSON.stringify({ merged_into_id: keep.id, actor_user_id: input.actor.id }),
      ],
    );
    await tx.sql(
      `insert into privacy_audit_logs (account_id, action, entity_type, entity_id, detail, actor_user_id)
       values ($1,'lead_merged','lead',$2,$3::jsonb,$4)`,
      [input.accountId, keep.id, JSON.stringify({ merged_lead_id: other.id, moved, skipped }), input.actor.id],
    );
    return { ok: true as const, keepId: keep.id, moved, skipped };
  });
}
