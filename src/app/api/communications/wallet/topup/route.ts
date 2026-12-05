import { NextResponse } from "next/server";
import {
  createWalletTopupOrder,
  verifyAndCreditWalletTopup,
} from "@/lib/communications/wallet-topup";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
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
