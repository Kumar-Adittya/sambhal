import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { startCheckout } from "@/lib/billing/subscriptions";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as {
    plan_code?: string;
    billing_cycle?: "monthly" | "yearly";
    coupon_code?: string;
  };
  if (!body.plan_code) {
    return NextResponse.json({ error: "plan_code required" }, { status: 400 });
  }
  const result = await startCheckout({
    accountId: account.id,
    planCode: body.plan_code,
    billingCycle: body.billing_cycle || "monthly",
    couponCode: body.coupon_code,
  });
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
