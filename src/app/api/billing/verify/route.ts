import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  completeDemoCheckout,
  verifyAndActivatePayment,
} from "@/lib/billing/subscriptions";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    verification_token?: string;
    demo_complete?: boolean;
  };

  if (!body.razorpay_order_id) {
    return NextResponse.json({ error: "razorpay_order_id required" }, { status: 400 });
  }

  // Demo path still requires verification_token issued by checkout (not query-param trust)
  if (body.demo_complete) {
    if (!body.verification_token) {
      return NextResponse.json({ error: "verification_token required" }, { status: 400 });
    }
    const result = await completeDemoCheckout({
      accountId: account.id,
      orderId: body.razorpay_order_id,
      verificationToken: body.verification_token,
    });
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  }

  if (!body.razorpay_payment_id || !body.razorpay_signature) {
    return NextResponse.json({ error: "payment signature required" }, { status: 400 });
  }

  const result = await verifyAndActivatePayment({
    accountId: account.id,
    orderId: body.razorpay_order_id,
    paymentId: body.razorpay_payment_id,
    signature: body.razorpay_signature,
    verificationToken: body.verification_token,
  });
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}
