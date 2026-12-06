import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { asPaise } from "@/lib/communications/money";
import { communicationsProviderMode } from "@/lib/communications/env";

export type ActivePrice = {
  id: string;
  channel: string;
  category: string;
  destination: string;
  providerPaise: number;
  markupPaise: number;
  taxBps: number;
  unitLabel: string;
  status: string;
};

export function priceCategory(channel: string) {
  if (channel === "email") return "transactional";
  if (channel === "whatsapp") return "template";
  if (channel === "call") return "outbound";
  return "promotional";
}

/**
 * Map Meta WhatsApp template category → pricing category.
 * Falls back to legacy `template` catch-all when specific row missing.
 */
export function whatsappPriceCategory(
  metaCategory: string | null | undefined,
): string {
  const c = (metaCategory || "").toLowerCase().trim();
  if (c === "utility" || c === "marketing" || c === "authentication") return c;
  if (c === "service") return "utility";
  return "template";
}

type PriceRow = {
  id: string;
  channel: string;
  category: string;
  destination: string;
  provider_paise: number;
  markup_paise: number;
  tax_bps: number;
  unit_label: string;
  status: string | null;
};

function mapPrice(row: PriceRow): ActivePrice {
  return {
    id: row.id,
    channel: row.channel,
    category: row.category,
    destination: row.destination,
    providerPaise: asPaise(row.provider_paise),
    markupPaise: asPaise(row.markup_paise),
    taxBps: asPaise(row.tax_bps),
    unitLabel: row.unit_label,
    status: row.status || "draft",
  };
}

async function selectGlobalPrice(
  channel: string,
  category: string,
  destination: string,
  live: boolean,
): Promise<ActivePrice | null> {
  const row = await sqlOne<PriceRow>(
    live
      ? `select id, channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
                coalesce(status, 'draft') as status
         from provider_pricing
         where channel = $1 and category = $2 and destination = $3
           and coalesce(status, 'draft') = 'active'
           and effective_from <= now()
           and (effective_to is null or effective_to > now())
         order by effective_from desc, created_at desc
         limit 1`
      : `select id, channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
                coalesce(status, 'draft') as status
         from provider_pricing
         where channel = $1 and category = $2 and destination = $3
           and effective_from <= now()
           and (effective_to is null or effective_to > now())
         order by
           case coalesce(status, 'draft')
             when 'active' then 0
             when 'verified' then 1
             else 2
           end,
           effective_from desc, created_at desc
         limit 1`,
    [channel, category, destination],
  );
  if (!row) return null;
  if (live && row.status !== "active") return null;
  return mapPrice(row);
}

async function selectTenantOverride(
  accountId: string,
  channel: string,
  category: string,
  destination: string,
  live: boolean,
): Promise<ActivePrice | null> {
  try {
    const row = await sqlOne<PriceRow>(
      live
        ? `select id::text as id, channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
                  coalesce(status, 'draft') as status
           from account_provider_pricing
           where account_id = $1 and channel = $2 and category = $3 and destination = $4
             and coalesce(status, 'draft') = 'active'
             and effective_from <= now()
             and (effective_to is null or effective_to > now())
           order by effective_from desc, created_at desc
           limit 1`
        : `select id::text as id, channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
                  coalesce(status, 'draft') as status
           from account_provider_pricing
           where account_id = $1 and channel = $2 and category = $3 and destination = $4
             and effective_from <= now()
             and (effective_to is null or effective_to > now())
           order by
             case coalesce(status, 'draft')
               when 'active' then 0
               when 'verified' then 1
               else 2
             end,
             effective_from desc, created_at desc
           limit 1`,
      [accountId, channel, category, destination],
    );
    if (!row) return null;
    if (live && row.status !== "active") return null;
    return mapPrice(row);
  } catch {
    // Table may be absent before migration 035.
    return null;
  }
}

/**
 * Live launches require status=active. Mock/dev may use draft seed rows.
 * Optional accountId applies tenant override when present.
 */
export async function getActivePrice(
  channel: string,
  category = priceCategory(channel),
  destination = "IN",
  accountId?: string | null,
): Promise<ActivePrice | null> {
  await ensureSeeded();
  const live = communicationsProviderMode() === "live";
  if (accountId) {
    const override = await selectTenantOverride(
      accountId,
      channel,
      category,
      destination,
      live,
    );
    if (override) return override;
  }
  const primary = await selectGlobalPrice(channel, category, destination, live);
  if (primary) return primary;
  // WhatsApp: fall back from utility/marketing/authentication → legacy `template`.
  if (channel === "whatsapp" && category !== "template") {
    return selectGlobalPrice(channel, "template", destination, live);
  }
  return null;
}

/** Resolve WhatsApp campaign price from Meta template category (+ tenant override). */
export async function getWhatsAppTemplatePrice(input: {
  accountId: string;
  metaCategory?: string | null;
  destination?: string;
}): Promise<ActivePrice | null> {
  const category = whatsappPriceCategory(input.metaCategory);
  return getActivePrice(
    "whatsapp",
    category,
    input.destination || "IN",
    input.accountId,
  );
}

export async function insertPriceVersion(input: {
  channel: string;
  category: string;
  destination: string;
  providerPaise: number;
  markupPaise: number;
  taxBps: number;
  unitLabel: string;
  status?: "draft" | "verified" | "active" | "expired";
  vendorCostPaise?: number;
  verifiedBy?: string;
  verificationSource?: string;
}) {
  await ensureSeeded();
  const status = input.status || "draft";
  return sqlOne<{ id: string }>(
    `insert into provider_pricing (
       channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
       status, vendor_cost_paise, verified_at, verified_by, verification_source
     ) values (
       $1,$2,$3,$4,$5,$6,$7,
       $8,$9,
       case when $8 in ('verified','active') then now() else null end,
       $10,$11
     )
     returning id`,
    [
      input.channel,
      input.category,
      input.destination,
      input.providerPaise,
      input.markupPaise,
      input.taxBps,
      input.unitLabel,
      status,
      input.vendorCostPaise ?? null,
      input.verifiedBy ?? null,
      input.verificationSource ?? null,
    ],
  );
}

export async function activatePrice(priceId: string, actor: string, source: string) {
  await ensureSeeded();
  return sqlOne(
    `update provider_pricing
     set status = 'active',
         verified_at = now(),
         verified_by = $2,
         verification_source = $3
     where id = $1
     returning id, status`,
    [priceId, actor, source],
  );
}

export async function listPrices() {
  await ensureSeeded();
  return sql(
    `select id, channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label,
            coalesce(status, 'draft') as status, effective_from, effective_to, verified_at, verification_source
     from provider_pricing
     order by channel, category, effective_from desc`,
  );
}
