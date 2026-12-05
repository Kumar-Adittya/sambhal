import { NextResponse } from "next/server";
import { getWallet, listWalletTransactions } from "@/lib/communications/wallet";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const [wallet, transactions] = await Promise.all([
    getWallet(ctx.account.id),
    listWalletTransactions(ctx.account.id),
  ]);
  return NextResponse.json({ wallet, transactions });
}
