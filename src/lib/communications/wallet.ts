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

export async function listWalletTransactions(accountId: string, limit = 20) {
  await ensureSeeded();
  return sql(
    `select id, type, amount_paise, balance_after_paise, reason, created_at
     from wallet_transactions
     where account_id = $1
     order by created_at desc
     limit $2`,
    [accountId, limit],
  );
}

async function applyBalance(input: {
  accountId: string;
  amountPaise: number;
  type: "credit" | "reserve" | "release" | "adjustment";
  idempotencyKey: string;
  reason: string;
  campaignId?: string | null;
  actorUserId?: string | null;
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
      };
    }
    await tx.sql(
      `insert into communication_wallets (account_id) values ($1)
       on conflict (account_id) do nothing`,
      [input.accountId],
    );
    const wallet = await tx.sqlOne<{ balance_paise: number }>(
      `select balance_paise from communication_wallets where account_id = $1 for update`,
      [input.accountId],
    );
    const balance = asPaise(wallet?.balance_paise ?? 0);
    const next = balance + input.amountPaise;
    if (next < 0) {
      return {
        ok: false as const,
        error: "insufficient_balance" as const,
        balancePaise: balance,
      };
    }
    await tx.sql(
      `update communication_wallets set balance_paise = $2, updated_at = now()
       where account_id = $1`,
      [input.accountId, next],
    );
    await tx.sql(
      `insert into wallet_transactions (
         account_id, type, amount_paise, balance_after_paise, idempotency_key,
         campaign_id, reason, actor_user_id
       ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        input.accountId,
        input.type,
        input.amountPaise,
        next,
        input.idempotencyKey,
        input.campaignId ?? null,
        input.reason.trim(),
        input.actorUserId ?? null,
      ],
    );
    await tx.sql(
      `insert into privacy_audit_logs (account_id, action, entity_type, detail, actor_user_id)
       values ($1, 'wallet_adjusted', 'communication_wallet', $2::jsonb, $3)`,
      [
        input.accountId,
        JSON.stringify({
          type: input.type,
          amount_paise: input.amountPaise,
          reason: input.reason,
        }),
        input.actorUserId ?? null,
      ],
    );
    return { ok: true as const, duplicate: false, balancePaise: next };
  });
}

export function adjustWallet(input: {
  accountId: string;
  amountPaise: number;
  idempotencyKey: string;
  reason: string;
  actorUserId?: string | null;
}) {
  return applyBalance({
    ...input,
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
}) {
  return applyBalance({
    accountId: input.accountId,
    amountPaise: Math.abs(input.amountPaise),
    type: "release",
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    campaignId: input.campaignId,
  });
}
