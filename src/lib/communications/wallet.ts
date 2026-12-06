import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import { asPaise } from "@/lib/communications/money";

export async function getWallet(accountId: string) {
  await ensureSeeded();
  await sql(
    `insert into communication_wallets (account_id) values ($1)
     on conflict (account_id) do nothing`,
    [accountId],
  );
  const row = await sqlOne<{ balance_paise: number; low_balance_paise: number }>(
    `select balance_paise, low_balance_paise from communication_wallets where account_id = $1`,
    [accountId],
  );
  const balancePaise = asPaise(row?.balance_paise ?? 0);
  const lowBalancePaise = asPaise(row?.low_balance_paise ?? 0);
  return {
    balancePaise,
    lowBalancePaise,
    lowBalance: balancePaise < lowBalancePaise,
  };
}

export async function listWalletTransactions(
  accountId: string,
  options?: {
    limit?: number;
    type?: string | null;
    from?: string | null;
    to?: string | null;
  },
) {
  await ensureSeeded();
  const limit = Math.min(500, Math.max(1, options?.limit ?? 20));
  const params: unknown[] = [accountId];
  const clauses = ["account_id = $1"];
  if (options?.type?.trim()) {
    params.push(options.type.trim());
    clauses.push(`type = $${params.length}`);
  }
  if (options?.from?.trim()) {
    params.push(options.from.trim());
    clauses.push(`created_at >= $${params.length}::timestamptz`);
  }
  if (options?.to?.trim()) {
    params.push(options.to.trim());
    clauses.push(`created_at <= $${params.length}::timestamptz`);
  }
  params.push(limit);
  return sql<{
    id: string;
    type: string;
    amount_paise: number;
    balance_after_paise: number;
    reason: string;
    campaign_id: string | null;
    actor_user_id: string | null;
    created_at: string;
  }>(
    `select id, type, amount_paise, balance_after_paise, reason, campaign_id, actor_user_id, created_at
     from wallet_transactions
     where ${clauses.join(" and ")}
     order by created_at desc
     limit $${params.length}`,
    params,
  );
}

export async function getWalletSummary(accountId: string) {
  await ensureSeeded();
  const wallet = await getWallet(accountId);
  const totals = await sqlOne<{
    credits_paise: number;
    adjustments_debit_paise: number;
    reserved_paise: number;
    released_paise: number;
  }>(
    `select
       coalesce(sum(amount_paise) filter (where type = 'credit' and amount_paise > 0), 0) as credits_paise,
       coalesce(sum(-amount_paise) filter (where type = 'adjustment' and amount_paise < 0), 0) as adjustments_debit_paise,
       coalesce(sum(-amount_paise) filter (where type = 'reserve'), 0) as reserved_paise,
       coalesce(sum(amount_paise) filter (where type = 'release'), 0) as released_paise
     from wallet_transactions
     where account_id = $1`,
    [accountId],
  );
  const usage = await sqlOne<{ total: number }>(
    `select coalesce(sum(total_paise), 0) as total
     from communication_usage where account_id = $1`,
    [accountId],
  );
  const campaignSpend = await sql<{
    campaign_id: string;
    campaign_name: string | null;
    channel: string | null;
    spent_paise: number;
  }>(
    `select c.id as campaign_id, c.name as campaign_name, c.channel,
            coalesce(-sum(t.amount_paise) filter (where t.type in ('reserve', 'release')), 0)::bigint as spent_paise
     from marketing_campaigns c
     left join wallet_transactions t
       on t.campaign_id = c.id and t.account_id = c.account_id
     where c.account_id = $1 and c.channel in ('sms', 'email', 'whatsapp')
     group by c.id, c.name, c.channel
     having coalesce(-sum(t.amount_paise) filter (where t.type in ('reserve', 'release')), 0) <> 0
     order by spent_paise desc
     limit 50`,
    [accountId],
  );
  const creditsPaise = asPaise(totals?.credits_paise ?? 0);
  const reservedPaise = asPaise(totals?.reserved_paise ?? 0);
  const releasedPaise = asPaise(totals?.released_paise ?? 0);
  const netCampaignSpendPaise = Math.max(0, reservedPaise - releasedPaise);
  return {
    ...wallet,
    creditsIssuedPaise: creditsPaise,
    adminDebitsPaise: asPaise(totals?.adjustments_debit_paise ?? 0),
    campaignSpendPaise: netCampaignSpendPaise,
    usageSettledPaise: asPaise(usage?.total ?? 0),
    campaignSpend,
    /** Admin-issued credits are not Razorpay cash receipts / GST invoices. */
    fundingSource: "admin_managed" as const,
  };
}

export async function searchDealerWallets(input?: { q?: string; limit?: number }) {
  await ensureSeeded();
  const limit = Math.min(100, Math.max(1, input?.limit ?? 50));
  const q = input?.q?.trim() || "";
  if (q) {
    return sql<{
      account_id: string;
      slug: string;
      name: string;
      balance_paise: number;
      low_balance_paise: number;
      updated_at: string | null;
    }>(
      `select a.id as account_id, a.slug,
              coalesce(nullif(trim(p.business_name), ''), a.slug) as name,
              coalesce(w.balance_paise, 0) as balance_paise,
              coalesce(w.low_balance_paise, 0) as low_balance_paise,
              w.updated_at
       from accounts a
       left join dealer_profiles p on p.account_id = a.id
       left join communication_wallets w on w.account_id = a.id
       where a.slug ilike $1
          or coalesce(p.business_name, '') ilike $1
          or coalesce(a.product_name, '') ilike $1
       order by coalesce(w.balance_paise, 0) desc,
                coalesce(nullif(trim(p.business_name), ''), a.slug)
       limit $2`,
      [`%${q}%`, limit],
    );
  }
  return sql<{
    account_id: string;
    slug: string;
    name: string;
    balance_paise: number;
    low_balance_paise: number;
    updated_at: string | null;
  }>(
    `select a.id as account_id, a.slug,
            coalesce(nullif(trim(p.business_name), ''), a.slug) as name,
            coalesce(w.balance_paise, 0) as balance_paise,
            coalesce(w.low_balance_paise, 0) as low_balance_paise,
            w.updated_at
     from accounts a
     left join dealer_profiles p on p.account_id = a.id
     left join communication_wallets w on w.account_id = a.id
     order by coalesce(w.balance_paise, 0) desc,
              coalesce(nullif(trim(p.business_name), ''), a.slug)
     limit $1`,
    [limit],
  );
}

export async function getAdminWalletPlatformTotals() {
  await ensureSeeded();
  const row = await sqlOne<{
    dealers: number;
    outstanding_paise: number;
    credits_issued_paise: number;
    credits_consumed_paise: number;
    manual_adjustments: number;
  }>(
    `select
       (select count(*)::int from communication_wallets) as dealers,
       (select coalesce(sum(balance_paise), 0) from communication_wallets) as outstanding_paise,
       (select coalesce(sum(amount_paise), 0) from wallet_transactions
         where type = 'credit' and amount_paise > 0) as credits_issued_paise,
       (select coalesce(sum(-amount_paise), 0) from wallet_transactions
         where type = 'reserve') -
       (select coalesce(sum(amount_paise), 0) from wallet_transactions
         where type = 'release') as credits_consumed_paise,
       (select count(*)::int from wallet_transactions
         where type in ('credit', 'adjustment') and actor_user_id is not null) as manual_adjustments`,
  );
  return {
    dealersWithWallets: row?.dealers ?? 0,
    outstandingPaise: asPaise(row?.outstanding_paise ?? 0),
    creditsIssuedPaise: asPaise(row?.credits_issued_paise ?? 0),
    creditsConsumedPaise: Math.max(0, asPaise(row?.credits_consumed_paise ?? 0)),
    manualAdjustments: row?.manual_adjustments ?? 0,
  };
}

async function applyBalance(input: {
  accountId: string;
  amountPaise: number;
  type: "credit" | "reserve" | "release" | "adjustment" | "refund";
  idempotencyKey: string;
  reason: string;
  campaignId?: string | null;
  actorUserId?: string | null;
  referenceId?: string | null;
  pricingId?: string | null;
  meta?: Record<string, unknown>;
}) {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise === 0) {
    throw new Error("invalid_amount");
  }
  if (!input.reason.trim() || !input.idempotencyKey.trim()) {
    throw new Error("reason_required");
  }
  return withTransaction(async (tx) => {
    const existing = await tx.sqlOne<{ balance_after_paise: number }>(
      `select balance_after_paise from wallet_transactions
       where account_id = $1 and idempotency_key = $2`,
      [input.accountId, input.idempotencyKey],
    );
    if (existing) {
      return {
        ok: true as const,
        duplicate: true,
        balancePaise: asPaise(existing.balance_after_paise),
        previousBalancePaise: null as number | null,
      };
    }
    await tx.sql(
      `insert into communication_wallets (account_id) values ($1)
       on conflict (account_id) do nothing`,
      [input.accountId],
    );
    const wallet = await tx.sqlOne<{
      balance_paise: number;
      allow_negative_balance: boolean | null;
      credit_limit_paise: number | null;
    }>(
      `select balance_paise,
              coalesce(allow_negative_balance, false) as allow_negative_balance,
              coalesce(credit_limit_paise, 0) as credit_limit_paise
       from communication_wallets where account_id = $1 for update`,
      [input.accountId],
    );
    const balance = asPaise(wallet?.balance_paise ?? 0);
    const next = balance + input.amountPaise;
    const allowNegative = Boolean(wallet?.allow_negative_balance);
    const creditLimit = asPaise(wallet?.credit_limit_paise ?? 0);
    const floor = allowNegative ? -creditLimit : 0;
    if (next < floor) {
      return {
        ok: false as const,
        error: "insufficient_balance" as const,
        balancePaise: balance,
        previousBalancePaise: balance,
      };
    }
    await tx.sql(
      `update communication_wallets set balance_paise = $2, updated_at = now()
       where account_id = $1`,
      [input.accountId, next],
    );
    const inserted = await tx.sqlOne<{ id: string }>(
      `insert into wallet_transactions (
         account_id, type, amount_paise, balance_after_paise, idempotency_key,
         campaign_id, reason, actor_user_id, pricing_id, meta
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::uuid,$10::jsonb)
       on conflict (account_id, idempotency_key) do nothing
       returning id`,
      [
        input.accountId,
        input.type,
        input.amountPaise,
        next,
        input.idempotencyKey,
        input.campaignId ?? null,
        input.reason.trim(),
        input.actorUserId ?? null,
        input.pricingId ?? null,
        JSON.stringify(input.meta || {}),
      ],
    );
    if (!inserted) {
      // Concurrent duplicate — restore tentative balance mutation.
      const again = await tx.sqlOne<{ balance_after_paise: number }>(
        `select balance_after_paise from wallet_transactions
         where account_id = $1 and idempotency_key = $2`,
        [input.accountId, input.idempotencyKey],
      );
      await tx.sql(
        `update communication_wallets set balance_paise = $2, updated_at = now()
         where account_id = $1`,
        [input.accountId, balance],
      );
      return {
        ok: true as const,
        duplicate: true,
        balancePaise: asPaise(again?.balance_after_paise ?? balance),
        previousBalancePaise: null as number | null,
      };
    }
    await tx.sql(
      `insert into privacy_audit_logs (account_id, action, entity_type, detail, actor_user_id)
       values ($1, 'wallet_adjusted', 'communication_wallet', $2::jsonb, $3)`,
      [
        input.accountId,
        JSON.stringify({
          type: input.type,
          amount_paise: input.amountPaise,
          previous_balance_paise: balance,
          balance_after_paise: next,
          reason: input.reason,
          reference_id: input.referenceId || null,
          pricing_id: input.pricingId || null,
          funding_source:
            input.type === "credit" ||
            input.type === "adjustment" ||
            input.type === "refund"
              ? "admin_or_payment"
              : "campaign_usage",
          creates_payment_receipt: false,
          creates_gst_invoice: false,
        }),
        input.actorUserId ?? null,
      ],
    );
    return {
      ok: true as const,
      duplicate: false,
      balancePaise: next,
      previousBalancePaise: balance,
    };
  });
}

export function adjustWallet(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  reason: string;
  actorUserId?: string | null;
  referenceId?: string | null;
}) {
  const reason = input.referenceId?.trim()
    ? `${input.reason.trim()} [ref:${input.referenceId.trim().slice(0, 80)}]`
    : input.reason;
  return applyBalance({
    ...input,
    reason,
    type: input.amountPaise > 0 ? "credit" : "adjustment",
  });
}

export function reserveWallet(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  campaignId?: string | null;
  reason: string;
}) {
  return applyBalance({
    accountId: input.accountId,
    amountPaise: -Math.abs(input.amountPaise),
    type: "reserve",
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    campaignId: input.campaignId,
  });
}

export function releaseWallet(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  campaignId?: string | null;
  reason: string;
  pricingId?: string | null;
}) {
  return applyBalance({
    accountId: input.accountId,
    amountPaise: Math.abs(input.amountPaise),
    type: "release",
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    campaignId: input.campaignId,
    pricingId: input.pricingId,
  });
}

/**
 * Credit wallet for refunds / reversals (Razorpay refund or ops reversal).
 * Amount must be positive. Idempotent via idempotencyKey.
 */
export function refundWallet(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  reason: string;
  actorUserId?: string | null;
  referenceId?: string | null;
  campaignId?: string | null;
  meta?: Record<string, unknown>;
}) {
  return applyBalance({
    accountId: input.accountId,
    amountPaise: Math.abs(input.amountPaise),
    type: "refund",
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    actorUserId: input.actorUserId,
    referenceId: input.referenceId,
    campaignId: input.campaignId,
    meta: input.meta,
  });
}

export function reserveWalletWithPricing(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  campaignId?: string | null;
  reason: string;
  pricingId?: string | null;
}) {
  return applyBalance({
    accountId: input.accountId,
    amountPaise: -Math.abs(input.amountPaise),
    type: "reserve",
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    campaignId: input.campaignId,
    pricingId: input.pricingId,
  });
}

export function walletTransactionsToCsv(
  rows: Array<{
    created_at: string;
    type: string;
    amount_paise: number;
    balance_after_paise: number;
    reason: string;
    campaign_id?: string | null;
    actor_user_id?: string | null;
  }>,
) {
  const header = [
    "created_at",
    "type",
    "amount_paise",
    "balance_after_paise",
    "reason",
    "campaign_id",
    "actor_user_id",
  ];
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.created_at,
        row.type,
        row.amount_paise,
        row.balance_after_paise,
        row.reason,
        row.campaign_id || "",
        row.actor_user_id || "",
      ]
        .map(escape)
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}
