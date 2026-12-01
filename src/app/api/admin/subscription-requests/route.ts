import { NextResponse } from "next/server";
import { ensureSeeded, sql } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import {
  adminSetSubscriptionLifecycle,
  approveSubscriptionRequest,
  listAdminSubscriptionRequests,
  markRequestUnderReview,
  recordManualPayment,
  rejectSubscriptionRequest,
  verifyManualPayment,
} from "@/lib/billing/subscription-requests";
import { listSubscriptionAudit } from "@/lib/billing/audit";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";

async function requireSuperAdmin() {
  const ctx = await getDealerContext();
  if (ctx.user.role !== "super_admin" && ctx.account.slug !== "sambhal-admin") {
    throw new Error("forbidden");
  }
  return ctx;
}

export async function GET(request: Request) {
  await ensureSeeded();
  try {
    await requireSuperAdmin();
  } catch {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "admin_api", "subscription-requests");
  if (limited) return limited;

  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id");
  if (accountId) {
    const [entitlements, audit, payments, requests] = await Promise.all([
      getTenantEntitlements(accountId),
      listSubscriptionAudit(accountId, 50),
      sql(
        `select * from manual_payment_records where account_id=$1 order by created_at desc limit 50`,
        [accountId],
      ),
      sql(
        `select * from subscription_requests where account_id=$1 order by created_at desc limit 50`,
        [accountId],
      ),
    ]);
    return NextResponse.json({ entitlements, audit, payments, requests });
  }

  const requests = await listAdminSubscriptionRequests({
    q: url.searchParams.get("q") || undefined,
    status: url.searchParams.get("status") || undefined,
    plan: url.searchParams.get("plan") || undefined,
  });
  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  await ensureSeeded();
  let actor;
  try {
    actor = await requireSuperAdmin();
  } catch {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "admin_api", "subscription-requests-write");
  if (limited) return limited;

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "under_review") {
    const result = await markRequestUnderReview({
      requestId: String(body.request_id),
      actorUserId: actor.user.id,
      remarks: body.remarks ? String(body.remarks) : null,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "reject") {
    const result = await rejectSubscriptionRequest({
      requestId: String(body.request_id),
      actorUserId: actor.user.id,
      remarks: body.remarks ? String(body.remarks) : null,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "approve") {
    const result = await approveSubscriptionRequest({
      requestId: String(body.request_id),
      actorUserId: actor.user.id,
      remarks: body.remarks ? String(body.remarks) : null,
      startsAt: body.starts_at ? String(body.starts_at) : null,
      expiresAt: body.expires_at ? String(body.expires_at) : null,
      requireVerifiedPayment: Boolean(body.require_verified_payment),
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "record_payment") {
    if (!body.account_id || body.amount_inr == null || !body.payment_method) {
      return NextResponse.json({ error: "account_id, amount_inr, payment_method required" }, { status: 400 });
    }
    const result = await recordManualPayment({
      accountId: String(body.account_id),
      actorUserId: actor.user.id,
      amountInr: Number(body.amount_inr),
      paymentMethod: String(body.payment_method) as "upi" | "bank_transfer" | "cash" | "other",
      transactionReference: body.transaction_reference
        ? String(body.transaction_reference)
        : null,
      paymentDate: body.payment_date ? String(body.payment_date) : null,
      subscriptionRequestId: body.request_id ? String(body.request_id) : null,
      subscriptionId: body.subscription_id ? String(body.subscription_id) : null,
      internalRemarks: body.internal_remarks ? String(body.internal_remarks) : null,
      verificationStatus: body.verification_status
        ? (String(body.verification_status) as "unverified" | "verified" | "rejected")
        : "unverified",
    });
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  if (action === "verify_payment") {
    const result = await verifyManualPayment({
      paymentId: String(body.payment_id),
      actorUserId: actor.user.id,
      status: body.status === "rejected" ? "rejected" : "verified",
      remarks: body.remarks ? String(body.remarks) : null,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "lifecycle") {
    if (!body.account_id || !body.lifecycle_action) {
      return NextResponse.json({ error: "account_id and lifecycle_action required" }, { status: 400 });
    }
    const result = await adminSetSubscriptionLifecycle({
      accountId: String(body.account_id),
      actorUserId: actor.user.id,
      action: String(body.lifecycle_action) as
        | "extend"
        | "upgrade"
        | "downgrade"
        | "suspend"
        | "deactivate"
        | "reactivate",
      planCode: body.plan_code ? String(body.plan_code) : undefined,
      expiresAt: body.expires_at ? String(body.expires_at) : null,
      reason: body.reason ? String(body.reason) : null,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
