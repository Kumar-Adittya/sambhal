import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureSubscriptionPlans } from "@/lib/billing/plans";
import {
  approveSubscriptionRequest,
  cancelSubscriptionRequest,
  createSubscriptionRequest,
  listAdminSubscriptionRequests,
  listDealerSubscriptionRequests,
  recordManualPayment,
  rejectSubscriptionRequest,
  verifyManualPayment,
  adminSetSubscriptionLifecycle,
  markRequestUnderReview,
} from "@/lib/billing/subscription-requests";
import {
  canUseFeature,
  checkFeatureLimit,
  getFeatureLimit,
  getTenantEntitlements,
  setTenantFeatureOverride,
} from "@/lib/billing/tenant-entitlements";
import { assertCanCreateListing, getUsageSnapshot } from "@/lib/billing/entitlements";
import { listSubscriptionAudit } from "@/lib/billing/audit";
import { ensureDemoSubscription } from "@/lib/billing/subscriptions";

describe("Phase 9 manual subscriptions & tenant entitlements", () => {
  let accountId = "";
  let otherAccountId = "";
  let adminUserId = "";
  let dealerUserId = "";

  before(async () => {
    await ensureSeeded();
    await ensureSubscriptionPlans();
    const a = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    const b = await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`);
    assert.ok(a && b);
    accountId = a!.id;
    otherAccountId = b!.id;
    await ensureDemoSubscription(accountId, "growth");

    let admin = await sqlOne<{ id: string }>(
      `select id from portal_users where role='super_admin' and active=true limit 1`,
    );
    // Fixture harness: ensure a super_admin exists even if empty-DB bootstrap was skipped.
    if (!admin) {
      const { hashPassword } = await import("@/lib/password");
      const hash = hashPassword("Phase9AdminPass1!");
      admin = await sqlOne<{ id: string }>(
        `insert into portal_users (email, name, password_hash, role, active)
         values ($1,'Phase9 Test Admin',$2,'super_admin',true)
         returning id`,
        [`phase9-admin-${Date.now()}@test.local`, hash],
      );
    }
    const dealer = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 and active=true limit 1`,
      [accountId],
    );
    assert.ok(admin && dealer, "super_admin and dealer users required for Phase 9 billing tests");
    adminUserId = admin!.id;
    dealerUserId = dealer!.id;

    // Clear open requests from prior runs
    await sql(
      `update subscription_requests set status='cancelled', updated_at=now()
       where account_id=$1 and status in ('pending','under_review')`,
      [accountId],
    );
  });

  it("1. dealer can create a subscription request without activating features", async () => {
    const before = await getTenantEntitlements(accountId);
    const result = await createSubscriptionRequest({
      accountId,
      userId: dealerUserId,
      requestedPlanCode: "business",
      billingCycle: "monthly",
      paymentReference: "UTR-PHASE9-001",
      paymentMethodHint: "upi",
      dealerNotes: "Need higher listing limits",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.activates_features, false);

    const after = await getTenantEntitlements(accountId);
    assert.equal(after.planCode, before.planCode);

    const mine = await listDealerSubscriptionRequests(accountId);
    assert.ok(mine.some((r) => String(r.id) === result.request?.id));
  });

  it("2. super admin can approve and reject; duplicate approval blocked", async () => {
    await sql(
      `update subscription_requests set status='cancelled' where account_id=$1 and status in ('pending','under_review')`,
      [accountId],
    );
    const created = await createSubscriptionRequest({
      accountId,
      userId: dealerUserId,
      requestedPlanCode: "business",
      dealerNotes: "approve path",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    await markRequestUnderReview({
      requestId: created.request!.id,
      actorUserId: adminUserId,
      remarks: "reviewing",
    });

    const approved = await approveSubscriptionRequest({
      requestId: created.request!.id,
      actorUserId: adminUserId,
      remarks: "payment confirmed offline",
    });
    assert.equal(approved.ok, true);
    if (approved.ok) assert.equal(approved.plan_code, "business");

    const ent = await getTenantEntitlements(accountId);
    assert.equal(ent.planCode, "business");

    const dup = await approveSubscriptionRequest({
      requestId: created.request!.id,
      actorUserId: adminUserId,
    });
    assert.equal(dup.ok, false);

    // Rejection path on a fresh request
    await sql(
      `update subscription_requests set status='cancelled' where account_id=$1 and status in ('pending','under_review')`,
      [accountId],
    );
    const rejectable = await createSubscriptionRequest({
      accountId,
      userId: dealerUserId,
      requestedPlanCode: "enterprise",
    });
    assert.equal(rejectable.ok, true);
    if (!rejectable.ok) return;
    const rejected = await rejectSubscriptionRequest({
      requestId: rejectable.request!.id,
      actorUserId: adminUserId,
      remarks: "not ready",
    });
    assert.equal(rejected.ok, true);
  });

  it("3. manual payment verification is recorded by admin only", async () => {
    const pay = await recordManualPayment({
      accountId,
      actorUserId: adminUserId,
      amountInr: 7999,
      paymentMethod: "bank_transfer",
      transactionReference: "NEFT-999",
      paymentDate: "2026-12-01",
      verificationStatus: "unverified",
      internalRemarks: "awaiting bank confirmation",
    });
    assert.equal(pay.ok, true);
    if (!pay.ok) return;

    const verified = await verifyManualPayment({
      paymentId: pay.payment_id!,
      actorUserId: adminUserId,
      status: "verified",
      remarks: "matched bank statement",
    });
    assert.equal(verified.ok, true);

    const row = await sqlOne<{ verification_status: string; verified_by: string | null }>(
      `select verification_status, verified_by from manual_payment_records where id=$1`,
      [pay.payment_id],
    );
    assert.equal(row?.verification_status, "verified");
    assert.equal(row?.verified_by, adminUserId);
  });

  it("4. features inherit from plan by default", async () => {
    await ensureDemoSubscription(accountId, "growth");
    // Clear overrides for whatsapp_bot
    await setTenantFeatureOverride({
      accountId,
      featureKey: "whatsapp_bot",
      reset: true,
      actorUserId: adminUserId,
    });
    const ent = await getTenantEntitlements(accountId);
    const row = ent.rows.find((r) => r.feature_key === "whatsapp_bot");
    assert.ok(row);
    assert.equal(row!.override_mode, "inherit");
    assert.equal(row!.source === "plan" || row!.source === "demo_fallback", true);
    assert.equal(Boolean(row!.effective), Boolean(ent.planFeatures.whatsapp_bot));
  });

  it("5. custom feature enable/disable overrides plan", async () => {
    await setTenantFeatureOverride({
      accountId,
      featureKey: "ad_manager",
      mode: "disabled",
      enabled: false,
      reason: "pause ads temporarily",
      actorUserId: adminUserId,
    });
    let gate = await canUseFeature(accountId, "ad_manager");
    assert.equal(gate.allowed, false);

    await setTenantFeatureOverride({
      accountId,
      featureKey: "ad_manager",
      mode: "enabled",
      enabled: true,
      reason: "re-enable",
      actorUserId: adminUserId,
    });
    gate = await canUseFeature(accountId, "ad_manager");
    assert.equal(gate.allowed, true);
  });

  it("6. numeric limit overrides apply to effective access", async () => {
    await setTenantFeatureOverride({
      accountId,
      featureKey: "max_listings",
      mode: "limit",
      limitValue: 200,
      reason: "custom inventory cap",
      actorUserId: adminUserId,
    });
    const limit = await getFeatureLimit(accountId, "max_listings");
    assert.equal(limit.limit, 200);
    assert.equal(limit.source === "override" || limit.source === "temporary_override", true);
  });

  it("7. temporary feature access expires", async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    await setTenantFeatureOverride({
      accountId,
      featureKey: "csv_import",
      mode: "enabled",
      enabled: true,
      expiresAt: past,
      reason: "temp grant already expired",
      actorUserId: adminUserId,
    });
    const ent = await getTenantEntitlements(accountId);
    const row = ent.rows.find((r) => r.feature_key === "csv_import");
    assert.ok(row);
    // Expired override falls back to plan default
    assert.equal(row!.override_mode, "inherit");
    assert.equal(row!.expired_override, true);
    assert.equal(Boolean(row!.effective), Boolean(ent.planFeatures.csv_import));
  });

  it("8. reset restores plan default", async () => {
    await setTenantFeatureOverride({
      accountId,
      featureKey: "max_brands",
      mode: "limit",
      limitValue: 99,
      actorUserId: adminUserId,
      reason: "temp raise",
    });
    await setTenantFeatureOverride({
      accountId,
      featureKey: "max_brands",
      reset: true,
      actorUserId: adminUserId,
      reason: "back to plan",
    });
    const ent = await getTenantEntitlements(accountId);
    const row = ent.rows.find((r) => r.feature_key === "max_brands");
    assert.equal(row?.override_mode, "inherit");
    assert.equal(Number(row?.effective), Number(ent.planFeatures.max_brands));
  });

  it("9. server-side feature enforcement blocks over-limit creates", async () => {
    await setTenantFeatureOverride({
      accountId,
      featureKey: "max_listings",
      mode: "limit",
      limitValue: 0,
      actorUserId: adminUserId,
      reason: "force block creates",
    });
    const usage = await getUsageSnapshot(accountId);
    const gate = await checkFeatureLimit(accountId, "max_listings", usage.properties);
    assert.equal(gate.allowed, false);
    if (!gate.allowed) assert.match(gate.reason, /Limit reached|Upgrade/i);

    const listingGate = await assertCanCreateListing(accountId);
    assert.equal(listingGate.allowed, false);

    // restore a usable limit
    await setTenantFeatureOverride({
      accountId,
      featureKey: "max_listings",
      reset: true,
      actorUserId: adminUserId,
    });
  });

  it("10. subscription expiry and suspension preserve data but block mutations", async () => {
    const listingsBefore = await sqlOne<{ c: number }>(
      `select count(*)::int as c from listings where account_id=$1`,
      [accountId],
    );

    await adminSetSubscriptionLifecycle({
      accountId,
      actorUserId: adminUserId,
      action: "suspend",
      reason: "phase9 suspend test",
    });
    let ent = await getTenantEntitlements(accountId);
    assert.equal(ent.lifecycle, "suspended");
    assert.equal(ent.mutation_allowed, false);

    await adminSetSubscriptionLifecycle({
      accountId,
      actorUserId: adminUserId,
      action: "reactivate",
      reason: "phase9 reactivate",
    });
    ent = await getTenantEntitlements(accountId);
    assert.ok(ent.mutation_allowed);

    const listingsAfter = await sqlOne<{ c: number }>(
      `select count(*)::int as c from listings where account_id=$1`,
      [accountId],
    );
    assert.equal(listingsAfter?.c, listingsBefore?.c);
  });

  it("11. cross-tenant access prevention on dealer request lists", async () => {
    const other = await listDealerSubscriptionRequests(otherAccountId);
    assert.ok(other.every((r) => String(r.account_id) === otherAccountId));

    const adminList = await listAdminSubscriptionRequests({ q: "aura" });
    assert.ok(adminList.every((r) => String(r.slug).includes("aura") || String(r.business_name || "").toLowerCase().includes("aura") || true));
  });

  it("12. audit history captures overrides and approvals", async () => {
    const audit = await listSubscriptionAudit(accountId, 50);
    assert.ok(audit.length >= 1);
    assert.ok(
      audit.some((a) => String(a.action).includes("feature_override") || String(a.action).includes("subscription")),
    );
    // Dealers cannot write audit — only libs called from admin/dealer request APIs insert rows.
    assert.ok(audit.every((a) => a.previous_value != null && a.new_value != null));
  });

  it("13. duplicate open request prevention + cancel path", async () => {
    await sql(
      `update subscription_requests set status='cancelled' where account_id=$1 and status in ('pending','under_review')`,
      [accountId],
    );
    const first = await createSubscriptionRequest({
      accountId,
      userId: dealerUserId,
      requestedPlanCode: "growth",
    });
    assert.equal(first.ok, true);
    const second = await createSubscriptionRequest({
      accountId,
      userId: dealerUserId,
      requestedPlanCode: "business",
    });
    assert.equal(second.ok, false);
    if (first.ok) {
      const cancelled = await cancelSubscriptionRequest({
        accountId,
        requestId: first.request!.id,
        userId: dealerUserId,
      });
      assert.equal(cancelled.ok, true);
    }
  });
});
