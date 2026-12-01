import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import {
  getBillingAdminOverview,
  listAllPlansAdmin,
  listSubscribers,
  manualSubscriptionAdjust,
  setAccountSuspended,
  updatePlanFeatureAdmin,
  updatePlanPricing,
  upsertCoupon,
} from "@/lib/billing/admin";
import { renewDueSubscriptions } from "@/lib/billing/subscriptions";

export async function GET() {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;
  const [overview, plans, subscribers] = await Promise.all([
    getBillingAdminOverview(),
    listAllPlansAdmin(),
    listSubscribers(150),
  ]);
  return NextResponse.json({ overview, plans, subscribers });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;
  const user = gate.user;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "update_plan") {
    const plan = await updatePlanPricing({
      planId: String(body.plan_id),
      priceMonthly: body.price_inr_monthly != null ? Number(body.price_inr_monthly) : undefined,
      priceYearly: body.price_inr_yearly != null ? Number(body.price_inr_yearly) : undefined,
      name: body.name != null ? String(body.name) : undefined,
      description: body.description != null ? String(body.description) : undefined,
      active: body.active != null ? Boolean(body.active) : undefined,
      isPublic: body.is_public != null ? Boolean(body.is_public) : undefined,
    });
    revalidatePath("/admin/billing");
    revalidatePath("/pricing");
    return NextResponse.json({ plan });
  }

  if (action === "update_feature") {
    await updatePlanFeatureAdmin(
      String(body.plan_id),
      String(body.feature_key),
      body.feature_value as string | number | boolean,
    );
    revalidatePath("/admin/billing");
    return NextResponse.json({ ok: true });
  }

  if (action === "manual_adjust") {
    const result = await manualSubscriptionAdjust({
      accountId: String(body.account_id),
      planCode: String(body.plan_code),
      status: String(body.status || "active") as "active" | "paused" | "cancelled" | "expired",
      actorUserId: user.id,
      note: body.note ? String(body.note) : undefined,
    });
    revalidatePath("/admin/billing");
    return NextResponse.json(result);
  }

  if (action === "suspend" || action === "reactivate") {
    const result = await setAccountSuspended(
      String(body.account_id),
      action === "suspend",
      body.reason ? String(body.reason) : undefined,
    );
    revalidatePath("/admin");
    revalidatePath("/admin/billing");
    return NextResponse.json(result);
  }

  if (action === "upsert_coupon") {
    const coupon = await upsertCoupon({
      code: String(body.code || ""),
      percentOff: body.percent_off != null ? Number(body.percent_off) : null,
      amountOffInr: body.amount_off_inr != null ? Number(body.amount_off_inr) : null,
      description: body.description ? String(body.description) : undefined,
      maxRedemptions: body.max_redemptions != null ? Number(body.max_redemptions) : null,
      expiresAt: body.expires_at ? String(body.expires_at) : null,
      active: body.active != null ? Boolean(body.active) : true,
    });
    return NextResponse.json({ coupon });
  }

  if (action === "renew_due") {
    const result = await renewDueSubscriptions(50);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
