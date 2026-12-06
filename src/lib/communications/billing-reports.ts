/**
 * Phase 10 — Billing / usage / margin reports (tenant-scoped).
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { asPaise } from "@/lib/communications/money";
import { listWalletTransactions, getWalletSummary } from "@/lib/communications/wallet";

export async function getChannelUsageReport(input: {
  accountId: string;
  from?: string | null;
  to?: string | null;
}) {
  await ensureSeeded();
  const params: unknown[] = [input.accountId];
  const clauses = ["account_id = $1"];
  if (input.from?.trim()) {
    params.push(input.from.trim());
    clauses.push(`created_at >= $${params.length}::timestamptz`);
  }
  if (input.to?.trim()) {
    params.push(input.to.trim());
    clauses.push(`created_at <= $${params.length}::timestamptz`);
  }
  const rows = await sql<{
    channel: string;
    pricing_category: string | null;
    messages: number;
    units: number;
    provider_paise: number;
    markup_paise: number;
    tax_paise: number;
    total_paise: number;
  }>(
    `select channel,
            coalesce(pricing_category, '') as pricing_category,
            count(*)::int as messages,
            coalesce(sum(units), 0)::int as units,
            coalesce(sum(provider_paise), 0)::bigint as provider_paise,
            coalesce(sum(markup_paise), 0)::bigint as markup_paise,
            coalesce(sum(tax_paise), 0)::bigint as tax_paise,
            coalesce(sum(total_paise), 0)::bigint as total_paise
     from communication_usage
     where ${clauses.join(" and ")}
     group by channel, coalesce(pricing_category, '')
     order by channel, pricing_category`,
    params,
  );
  return rows.map((r) => ({
    channel: r.channel,
    pricingCategory: r.pricing_category || null,
    messages: r.messages,
    units: r.units,
    providerPaise: asPaise(r.provider_paise),
    markupPaise: asPaise(r.markup_paise),
    taxPaise: asPaise(r.tax_paise),
    totalPaise: asPaise(r.total_paise),
    marginPaise: asPaise(r.markup_paise),
  }));
}

export async function getBillingStatement(input: {
  accountId: string;
  from?: string | null;
  to?: string | null;
  limit?: number;
}) {
  await ensureSeeded();
  const summary = await getWalletSummary(input.accountId);
  const usage = await getChannelUsageReport(input);
  const transactions = await listWalletTransactions(input.accountId, {
    limit: input.limit ?? 100,
    from: input.from,
    to: input.to,
  });
  const providerCost = usage.reduce((s, u) => s + u.providerPaise, 0);
  const revenue = usage.reduce((s, u) => s + u.totalPaise, 0);
  const margin = usage.reduce((s, u) => s + u.marginPaise, 0);
  return {
    wallet: summary,
    usageByChannel: usage,
    transactions,
    totals: {
      providerCostPaise: providerCost,
      revenuePaise: revenue,
      marginPaise: margin,
      taxPaise: usage.reduce((s, u) => s + u.taxPaise, 0),
    },
    fundingSource: "admin_managed" as const,
    note: "Provider seed prices are configuration records, not live Meta/MSG91/SES rate guarantees.",
  };
}

export function billingStatementToCsv(statement: Awaited<ReturnType<typeof getBillingStatement>>) {
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    "section,channel,category,messages,provider_paise,markup_paise,tax_paise,total_paise",
  ];
  for (const u of statement.usageByChannel) {
    lines.push(
      [
        "usage",
        u.channel,
        u.pricingCategory || "",
        u.messages,
        u.providerPaise,
        u.markupPaise,
        u.taxPaise,
        u.totalPaise,
      ]
        .map(escape)
        .join(","),
    );
  }
  lines.push("");
  lines.push("created_at,type,amount_paise,balance_after_paise,reason");
  for (const t of statement.transactions) {
    lines.push(
      [t.created_at, t.type, t.amount_paise, t.balance_after_paise, t.reason]
        .map(escape)
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export async function getPlatformMarginOverview() {
  await ensureSeeded();
  const row = await sqlOne<{
    provider_paise: number;
    markup_paise: number;
    tax_paise: number;
    total_paise: number;
    messages: number;
  }>(
    `select
       coalesce(sum(provider_paise), 0)::bigint as provider_paise,
       coalesce(sum(markup_paise), 0)::bigint as markup_paise,
       coalesce(sum(tax_paise), 0)::bigint as tax_paise,
       coalesce(sum(total_paise), 0)::bigint as total_paise,
       count(*)::int as messages
     from communication_usage`,
  );
  return {
    messages: row?.messages ?? 0,
    providerCostPaise: asPaise(row?.provider_paise ?? 0),
    markupPaise: asPaise(row?.markup_paise ?? 0),
    taxPaise: asPaise(row?.tax_paise ?? 0),
    revenuePaise: asPaise(row?.total_paise ?? 0),
    marginPaise: asPaise(row?.markup_paise ?? 0),
  };
}
