import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  getAccountEntitlements,
  getUsageSnapshot,
} from "@/lib/billing/entitlements";
import {
  cancelSubscription,
  changePlan,
  getActiveSubscription,
  listInvoices,
  listPayments,
  markPaymentFailed,
} from "@/lib/billing/subscriptions";
import { listPublicPlans } from "@/lib/billing/plans";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const [subscription, payments, invoices, entitlements, usage, plans] =
    await Promise.all([
      getActiveSubscription(account.id),
      listPayments(account.id),
      listInvoices(account.id),
      getAccountEntitlements(account.id),
      getUsageSnapshot(account.id),
      listPublicPlans(),
    ]);
  return NextResponse.json({
    subscription,
    payments,
    invoices,
    entitlements,
    usage,
    plans,
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "cancel") {
    const result = await cancelSubscription(account.id, body.at_period_end !== false);
    revalidatePath("/portal/billing");
    return NextResponse.json(result);
  }
  if (action === "change_plan") {
    const result = await changePlan({
      accountId: account.id,
      planCode: String(body.plan_code || ""),
      billingCycle: body.billing_cycle === "yearly" ? "yearly" : "monthly",
    });
    revalidatePath("/portal/billing");
    return NextResponse.json(result);
  }
  if (action === "mark_failed" && body.order_id) {
    const result = await markPaymentFailed({
      accountId: account.id,
      orderId: String(body.order_id),
      reason: String(body.reason || "user_cancelled"),
    });
    return NextResponse.json(result);
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
