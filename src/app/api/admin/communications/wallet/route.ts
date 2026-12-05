import { NextResponse } from "next/server";
import { inrToPaise } from "@/lib/communications/money";
import {
  adjustWallet,
  getAdminWalletPlatformTotals,
  getWallet,
  getWalletSummary,
  listWalletTransactions,
  searchDealerWallets,
  walletTransactionsToCsv,
} from "@/lib/communications/wallet";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";

/**
 * Super-admin communication wallet management.
 * Dealers cannot call this route. Adjustments never create Razorpay receipts/GST invoices.
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;

  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";
  const accountSlug = url.searchParams.get("account_slug") || "";
  const format = url.searchParams.get("format") || "json";
  const type = url.searchParams.get("type");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (accountSlug) {
    const account = await sqlOne<{ id: string; slug: string; name: string }>(
      `select id, slug, name from accounts where slug = $1`,
      [accountSlug.trim()],
    );
    if (!account) return NextResponse.json({ error: "account_not_found" }, { status: 404 });
    const [summary, transactions] = await Promise.all([
      getWalletSummary(account.id),
      listWalletTransactions(account.id, {
        limit: 200,
        type,
        from,
        to,
      }),
    ]);
    if (format === "csv") {
      const csv = walletTransactionsToCsv(transactions);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="wallet-${account.slug}.csv"`,
        },
      });
    }
    return NextResponse.json({
      account,
      summary,
      transactions,
      note: "Admin-issued credits are not payment receipts or GST invoices.",
    });
  }

  const [dealers, platform] = await Promise.all([
    searchDealerWallets({ q, limit: 80 }),
    getAdminWalletPlatformTotals(),
  ]);
  return NextResponse.json({
    dealers,
    platform,
    funding_source: "admin_managed",
    note: "Outstanding balances are communication credits, not cash received via Razorpay.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    account_slug?: string;
    amount_inr?: number | string;
    reason?: string;
    idempotency_key?: string;
    reference_id?: string;
    transaction_type?: string;
    confirm?: boolean | string;
  } | null;

  const slug = String(body?.account_slug || "").trim();
  const reason = String(body?.reason || "").trim();
  if (!slug || !reason) {
    return NextResponse.json({ error: "account_slug and reason required" }, { status: 400 });
  }
  if (body?.confirm !== true && body?.confirm !== "true" && body?.confirm !== "on") {
    return NextResponse.json(
      { error: "confirm_required", message: "Set confirm=true to apply the adjustment." },
      { status: 400 },
    );
  }

  const account = await sqlOne<{ id: string }>(`select id from accounts where slug = $1`, [slug]);
  if (!account) return NextResponse.json({ error: "account_not_found" }, { status: 404 });

  let amountPaise: number;
  try {
    amountPaise = inrToPaise(body?.amount_inr);
  } catch {
    return NextResponse.json({ error: "amount_inr required" }, { status: 400 });
  }

  const txType = String(body?.transaction_type || "").trim().toLowerCase();
  if (txType === "debit" || txType === "deduct") {
    amountPaise = -Math.abs(amountPaise);
  } else if (txType === "credit" || txType === "add") {
    amountPaise = Math.abs(amountPaise);
  }

  const referenceId = String(body?.reference_id || "").trim().slice(0, 80) || null;
  const idempotencyKey =
    String(body?.idempotency_key || "")
      .trim()
      .slice(0, 120) ||
    `admin:${ctx.user.id}:${slug}:${amountPaise}:${reason}:${referenceId || "noref"}`;

  const result = await adjustWallet({
    accountId: account.id,
    amountPaise,
    idempotencyKey,
    reason,
    actorUserId: ctx.user.id,
    referenceId,
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, balancePaise: result.balancePaise },
      { status: 409 },
    );
  }
  return NextResponse.json({
    wallet: await getWallet(account.id),
    adjustment: result,
    creates_payment_receipt: false,
    creates_gst_invoice: false,
    funding_source: "admin_managed",
  });
}
