import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { updatePublicOnboarding } from "@/lib/billing/registration";
import { startCheckout } from "@/lib/billing/subscriptions";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const step = Number(body.step || 1);

  if (body.action === "start_checkout" && body.plan_code) {
    const checkout = await startCheckout({
      accountId: account.id,
      planCode: String(body.plan_code),
      billingCycle: body.billing_cycle === "yearly" ? "yearly" : "monthly",
      couponCode: body.coupon_code ? String(body.coupon_code) : null,
    });
    return NextResponse.json(checkout);
  }

  const result = await updatePublicOnboarding(account.id, step, body);
  revalidatePath("/onboarding");
  revalidatePath("/portal/onboarding");
  return NextResponse.json(result);
}
