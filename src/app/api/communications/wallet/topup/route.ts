import { NextResponse } from "next/server";
import { isCommunicationsWalletTopupEnabled } from "@/lib/communications/env";
import {
  createWalletTopupOrder,
  verifyAndCreditWalletTopup,
} from "@/lib/communications/wallet-topup";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

const ADMIN_MANAGED_MESSAGE =
  "Communication credit recharge is currently managed by Sambhal Admin. Please contact your account administrator to request additional credits.";

/**
 * Dealer Razorpay wallet top-up. Disabled by default
 * (COMMUNICATIONS_WALLET_TOPUP_ENABLED). Code retained for reactivation.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;

  if (!isCommunicationsWalletTopupEnabled()) {
    return NextResponse.json(
      {
        error: "wallet_topup_disabled",
        message: ADMIN_MANAGED_MESSAGE,
        admin_managed: true,
      },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    amount_inr?: number;
    order_id?: string;
    payment_id?: string;
    signature?: string;
  } | null;

  if (body?.action === "verify") {
    if (!body.order_id || !body.payment_id || !body.signature) {
      return NextResponse.json(
        { error: "order_id, payment_id, and signature required" },
        { status: 400 },
      );
    }
    const result = await verifyAndCreditWalletTopup({
      accountId: ctx.account.id,
      orderId: body.order_id,
      paymentId: body.payment_id,
      signature: body.signature,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  }

  const amount = Number(body?.amount_inr || 0);
  const created = await createWalletTopupOrder({
    accountId: ctx.account.id,
    amountInr: amount,
    actorUserId: ctx.user?.id || null,
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: 400 });
  }
  return NextResponse.json(created, { status: 201 });
}
