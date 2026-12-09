import { ensureSeeded, sql, sqlOne } from "@/lib/db";

const FIELDS: Record<string, { column: string; kind: "text" | "number" | "bool" }> = {
  location: { column: "l.preferred_location", kind: "text" },
  status: { column: "l.status", kind: "text" },
  source: { column: "l.source", kind: "text" },
  property_type: { column: "l.interested_type", kind: "text" },
  assigned_to: { column: "l.assigned_to_user_id::text", kind: "text" },
  budget_min: { column: "l.budget_min", kind: "number" },
  budget_max: { column: "l.budget_max", kind: "number" },
  bhk: { column: "li.bhk", kind: "number" },
  sms_consent: { column: "l.sms_consent", kind: "bool" },
  email_consent: { column: "l.email_consent", kind: "bool" },
  whatsapp_consent: { column: "l.whatsapp_consent", kind: "bool" },
  phone_consent: { column: "l.phone_consent", kind: "bool" },
};

const OPS = new Set(["eq", "ilike", "gte", "lte", "is_true", "is_false"]);

export type AudienceRule = {
  field: string;
  op: string;
  value?: unknown;
};

export type AudienceFilter = {
  match: "and" | "or";
  rules: AudienceRule[];
};

export function parseAudienceFilter(value: unknown): AudienceFilter | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { match?: unknown; rules?: unknown };
  const match = raw.match === "or" ? "or" : "and";
  if (!Array.isArray(raw.rules)) return { match, rules: [] };
  if (raw.rules.length > 20) return null;
  const rules: AudienceRule[] = [];
  for (const rule of raw.rules) {
    if (!rule || typeof rule !== "object") return null;
    const field = String((rule as { field?: unknown }).field || "");
    const op = String((rule as { op?: unknown }).op || "");
    if (!FIELDS[field] || !OPS.has(op)) return null;
    rules.push({ field, op, value: (rule as { value?: unknown }).value });
  }
  return { match, rules };
}

const AUDIENCE_CONTACT_LIMIT = 5000;

function eligibleSql(channelParam: string) {
  return `(
    (${channelParam} = 'sms' and (
      l.sms_consent is true
      or exists (
        select 1 from communication_preferences p
        where p.account_id = l.account_id and p.sms_opt_in is true and p.mobile = l.mobile
      )
    ))
    or (${channelParam} = 'email' and (
      l.email_consent is true
      or exists (
        select 1 from communication_preferences p
        where p.account_id = l.account_id and p.email_opt_in is true
          and lower(p.email) = lower(l.email)
      )
    ))
    or (${channelParam} = 'whatsapp' and (
      l.whatsapp_consent is true
      or exists (
        select 1 from communication_preferences p
        where p.account_id = l.account_id and p.whatsapp_opt_in is true and p.mobile = l.mobile
      )
    ))
    or (${channelParam} = 'call' and (
      l.phone_consent is true
      or exists (
        select 1 from communication_preferences p
        where p.account_id = l.account_id and p.phone_opt_in is true and p.mobile = l.mobile
      )
    ))
  )
  and not exists (
    select 1 from suppression_list s
    where s.account_id = l.account_id
      and s.channel = ${channelParam}
      and (
        (${channelParam} = 'email' and lower(s.address) = lower(coalesce(l.email, '')))
        or (${channelParam} <> 'email' and s.address = coalesce(l.mobile, ''))
      )
  )`;
}

function buildFilterSql(filter: AudienceFilter, params: unknown[]) {
  const parts: string[] = [];
  for (const rule of filter.rules) {
    const field = FIELDS[rule.field];
    if (!field) continue;
    if (rule.op === "is_true" || rule.op === "is_false") {
      parts.push(`${field.column} is ${rule.op === "is_true" ? "true" : "not true"}`);
      continue;
    }
    params.push(rule.op === "ilike" ? `%${String(rule.value ?? "")}%` : rule.value ?? null);
    const ref = `$${params.length}`;
    if (rule.op === "eq") parts.push(`${field.column} = ${ref}`);
    else if (rule.op === "ilike") parts.push(`${field.column} ilike ${ref}`);
    else if (rule.op === "gte") parts.push(`${field.column} >= ${ref}`);
    else if (rule.op === "lte") parts.push(`${field.column} <= ${ref}`);
  }
  return parts.length ? parts.join(filter.match === "or" ? " or " : " and ") : "true";
}

export type AudienceContact = {
  id: string;
  name: string;
  mobile: string | null;
  whatsapp_number: string | null;
  email: string | null;
};

export async function previewAudience(
  accountId: string,
  channel: "sms" | "email" | "whatsapp" | "call",
  filter: AudienceFilter,
) {
  await ensureSeeded();
  const params: unknown[] = [accountId, channel];
  const ruleSql = buildFilterSql(filter, params);
  const rows = await sql<{
    matched: number;
    eligible: number;
    excluded: number;
  }>(
    `select
       count(*)::int as matched,
       count(*) filter (where eligible)::int as eligible,
       count(*) filter (where not eligible)::int as excluded
     from (
       select ${eligibleSql("$2")} as eligible
       from leads l
       left join listings li on li.id = l.listing_id and li.account_id = l.account_id
       where l.account_id = $1 and l.archived_at is null and (${ruleSql})
     ) audience`,
    params,
  );
  const sample = await sql<{ id: string; name: string }>(
    `select l.id, l.name
     from leads l
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where l.account_id = $1 and l.archived_at is null and (${ruleSql}) and ${eligibleSql("$2")}
     order by l.created_at desc
     limit 5`,
    params,
  );
  return {
    matched: rows[0]?.matched ?? 0,
    eligible: rows[0]?.eligible ?? 0,
    excluded: rows[0]?.excluded ?? 0,
    sample,
    notes: [
      "SMS and email require channel consent. A general lead consent flag is not promotional permission.",
      "WhatsApp promotional eligibility requires explicit WhatsApp opt-in.",
      "Call campaigns require phone_consent or phone_opt_in; DND/suppression is enforced at dial time.",
      "BHK uses the listing linked to the lead. There is no separate contact tag table.",
    ],
  };
}

export async function listAudienceContacts(
  accountId: string,
  channel: "sms" | "email" | "whatsapp" | "call",
  filter: AudienceFilter,
  limit = AUDIENCE_CONTACT_LIMIT,
) {
  await ensureSeeded();
  const params: unknown[] = [accountId, channel];
  const ruleSql = buildFilterSql(filter, params);
  const capped = Math.min(Math.max(1, limit), AUDIENCE_CONTACT_LIMIT);
  params.push(capped);
  const limitRef = `$${params.length}`;
  return sql<AudienceContact>(
    `select l.id, l.name, l.mobile, l.whatsapp_number, l.email
     from leads l
     left join listings li on li.id = l.listing_id and li.account_id = l.account_id
     where l.account_id = $1 and l.archived_at is null and (${ruleSql}) and ${eligibleSql("$2")}
     order by l.created_at desc
     limit ${limitRef}`,
    params,
  );
}

export async function getSegment(accountId: string, segmentId: string) {
  await ensureSeeded();
  return sqlOne<{
    id: string;
    name: string;
    filters: unknown;
    created_at: string;
  }>(
    `select id, name, filters, created_at
     from audience_segments
     where account_id = $1 and id = $2`,
    [accountId, segmentId],
  );
}

export async function listSegments(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, name, filters, created_at
     from audience_segments
     where account_id = $1
     order by created_at desc`,
    [accountId],
  );
}

export async function saveSegment(accountId: string, name: string, filters: AudienceFilter) {
  await ensureSeeded();
  return sqlOne(
    `insert into audience_segments (account_id, name, filters)
     values ($1, $2, $3::jsonb)
     returning id, name, filters, created_at`,
    [accountId, name, JSON.stringify(filters)],
  );
}
