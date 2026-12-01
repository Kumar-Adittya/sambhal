import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import {
  cancelSubscriptionRequest,
  createSubscriptionRequest,
  listDealerSubscriptionRequests,
} from "@/lib/billing/subscription-requests";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";
import { listPublicPlans, getPlanFeatures } from "@/lib/billing/plans";

export async function GET() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const [requests, entitlements, plans] = await Promise.all([
    listDealerSubscriptionRequests(account.id),
    getTenantEntitlements(account.id),
    listPublicPlans(),
  ]);

  const plansWithFeatures = await Promise.all(
    plans.map(async (p) => ({
      ...p,
      features: await getPlanFeatures(p.id),
    })),
  );

  return NextResponse.json({
    requests,
    entitlements: {
      planCode: entitlements.planCode,
      lifecycle: entitlements.lifecycle,
      subscriptionStatus: entitlements.subscriptionStatus,
      currentPeriodEnd: entitlements.currentPeriodEnd,
      features: entitlements.features,
      mutation_allowed: entitlements.mutation_allowed,
    },
    plans: plansWithFeatures,
    note: "Submitting a subscription request never activates features until Super Admin approval.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { account, user } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "create");

  if (action === "cancel") {
    if (!body.request_id) {
      return NextResponse.json({ error: "request_id required" }, { status: 400 });
    }
    const result = await cancelSubscriptionRequest({
      accountId: account.id,
      requestId: String(body.request_id),
      userId: user.id,
    });
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  }

  if (!body.plan_code) {
    return NextResponse.json({ error: "plan_code required" }, { status: 400 });
  }

  const result = await createSubscriptionRequest({
    accountId: account.id,
    userId: user.id,
    requestedPlanCode: String(body.plan_code),
    billingCycle: body.billing_cycle === "yearly" ? "yearly" : "monthly",
    paymentReference: body.payment_reference ? String(body.payment_reference) : null,
    paymentMethodHint: body.payment_method_hint
      ? (String(body.payment_method_hint) as "upi" | "bank_transfer" | "cash" | "other")
      : null,
    dealerNotes: body.dealer_notes ? String(body.dealer_notes) : null,
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: result.error === "open_request_exists" ? 409 : 400 });
  }
  return NextResponse.json(result, { status: 201 });
}
