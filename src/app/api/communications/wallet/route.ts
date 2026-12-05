import { NextResponse } from "next/server";
import {
  getWalletSummary,
  listWalletTransactions,
} from "@/lib/communications/wallet";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

/** Dealer read-only wallet view. Dealers cannot POST adjustments here. */
export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const [summary, transactions] = await Promise.all([
    getWalletSummary(ctx.account.id),
    listWalletTransactions(ctx.account.id, {
      limit: 50,
      type,
      from,
      to,
    }),
  ]);
  return NextResponse.json({
    wallet: summary,
    transactions,
    recharge: {
      admin_managed: true,
      message:
        "Communication credit recharge is currently managed by Sambhal Admin. Please contact your account administrator to request additional credits.",
    },
  });
}

export async function POST() {
  return NextResponse.json(
    {
      error: "forbidden",
      message:
        "Dealers cannot modify wallet balances. Communication credits are managed by Sambhal Admin.",
    },
    { status: 403 },
  );
}
