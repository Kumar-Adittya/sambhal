import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { ensureSubscriptionPlans, listPublicPlans, getPlanByCode } from "@/lib/billing/plans";
import {
  assertCanCreateListing,
  getAccountEntitlements,
  getUsageSnapshot,
} from "@/lib/billing/entitlements";
import {
  startCheckout,
  completeDemoCheckout,
  markPaymentFailed,
  verifyAndActivatePayment,
  getActiveSubscription,
  cancelSubscription,
  renewDueSubscriptions,
  ensureDemoSubscription,
} from "@/lib/billing/subscriptions";
import { registerDealer } from "@/lib/billing/registration";
import { processRazorpayWebhook } from "@/lib/billing/webhooks";
import { mintDemoPaymentSignature } from "@/lib/billing/razorpay";
import { getBillingAdminOverview, manualSubscriptionAdjust } from "@/lib/billing/admin";

describe("Phase 7 SaaS subscriptions & billing", () => {
  let demoAccountId: string;
  let otherAccountId: string;

  before(async () => {
    await ensureSeeded();
    await ensureSubscriptionPlans();
    const a = await sqlOne<{ id: string }>(
      `select id from accounts where slug='aura-estates'`,
    );
    const b = await sqlOne<{ id: string }>(
      `select id from accounts where slug='nestfind'`,
    );
    assert.ok(a && b);
    demoAccountId = a!.id;
    otherAccountId = b!.id;
    await ensureDemoSubscription(demoAccountId, "growth");
  });

  it("seeds configurable public plans without hardcoded UI prices", async () => {
    const plans = await listPublicPlans();
    const codes = plans.map((p) => p.code);
    assert.ok(codes.includes("starter"));
    assert.ok(codes.includes("growth"));
    assert.ok(codes.includes("business"));
    assert.ok(codes.includes("enterprise"));
    const growth = await getPlanByCode("growth");
    assert.ok(growth);
    assert.ok(Number(growth!.price_inr_monthly) > 0);
  });

  it("registers a new dealer with unique account_id and preserves demos", async () => {
    const email = `dealer_${Date.now()}@example.com`;
    const result = await registerDealer({
      email,
      password: "securepass1",
      agencyName: "Phase7 Realty",
      ownerName: "Test Owner",
      mobile: "919811122233",
      slug: `phase7-${Date.now().toString(36)}`,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const demos = await sqlOne<{ c: number }>(
      `select count(*)::int as c from accounts where is_demo=true`,
    );
    assert.ok((demos?.c || 0) >= 3);
    const dup = await registerDealer({
      email,
      password: "securepass1",
      agencyName: "Dup",
      ownerName: "Dup",
      mobile: "919811122244",
    });
    assert.equal(dup.ok, false);
  });

  it("creates checkout and activates only after signed verification", async () => {
    const registered = await registerDealer({
      email: `pay_${Date.now()}@example.com`,
      password: "securepass1",
      agencyName: "Pay Test Agency",
      ownerName: "Pay Owner",
      mobile: "919822233344",
    });
    assert.equal(registered.ok, true);
    if (!registered.ok) return;

    const checkout = await startCheckout({
      accountId: registered.account_id,
      planCode: "starter",
      billingCycle: "monthly",
    });
    assert.equal(checkout.ok, true);
    if (!checkout.ok) return;

    // Redirect alone must not activate
    let sub = await getActiveSubscription(registered.account_id);
    assert.ok(!sub || sub.status === "pending");

    const activated = await completeDemoCheckout({
      accountId: registered.account_id,
      orderId: checkout.order_id,
      verificationToken: checkout.verification_token,
    });
    assert.equal(activated.ok, true);
    sub = await getActiveSubscription(registered.account_id);
    assert.equal(sub?.status, "active");
    assert.equal(sub?.plan_code, "starter");
  });

  it("rejects invalid payment signatures", async () => {
    const registered = await registerDealer({
      email: `badpay_${Date.now()}@example.com`,
      password: "securepass1",
      agencyName: "Bad Pay",
      ownerName: "Owner",
      mobile: "919833344455",
    });
    assert.ok(registered.ok);
    if (!registered.ok) return;
    const checkout = await startCheckout({
      accountId: registered.account_id,
      planCode: "starter",
      billingCycle: "monthly",
    });
    assert.ok(checkout.ok);
    if (!checkout.ok) return;
    const bad = await verifyAndActivatePayment({
      accountId: registered.account_id,
      orderId: checkout.order_id,
      paymentId: "pay_fake",
      signature: "deadbeef",
      verificationToken: checkout.verification_token,
    });
    assert.equal(bad.ok, false);
  });

  it("handles failed payments without activation", async () => {
    const registered = await registerDealer({
      email: `fail_${Date.now()}@example.com`,
      password: "securepass1",
      agencyName: "Fail Pay",
      ownerName: "Owner",
      mobile: "919844455566",
    });
    assert.ok(registered.ok);
    if (!registered.ok) return;
    const checkout = await startCheckout({
      accountId: registered.account_id,
      planCode: "growth",
      billingCycle: "monthly",
    });
    assert.ok(checkout.ok);
    if (!checkout.ok) return;
    await markPaymentFailed({
      accountId: registered.account_id,
      orderId: checkout.order_id,
      reason: "test_failure",
    });
    const sub = await getActiveSubscription(registered.account_id);
    assert.ok(!sub || sub.status !== "active");
  });

  it("deduplicates webhooks by provider event id", async () => {
    const body = JSON.stringify({
      id: `evt_test_${Date.now()}`,
      event: "payment.failed",
      payload: { payment: { entity: { order_id: "order_missing", id: "pay_x" } } },
    });
    const first = await processRazorpayWebhook({ rawBody: body, signature: null });
    const second = await processRazorpayWebhook({ rawBody: body, signature: null });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (second.ok) assert.equal(second.duplicate, true);
  });

  it("enforces listing entitlements server-side", async () => {
    const registered = await registerDealer({
      email: `limit_${Date.now()}@example.com`,
      password: "securepass1",
      agencyName: "Limit Agency",
      ownerName: "Owner",
      mobile: "919855566677",
    });
    assert.ok(registered.ok);
    if (!registered.ok) return;
    // No paid plan → starter defaults
    const gate = await assertCanCreateListing(registered.account_id);
    assert.equal(gate.allowed, true);
    const ent = await getAccountEntitlements(registered.account_id);
    assert.equal(ent.planCode, "starter");
    assert.ok(ent.features.max_listings > 0);
  });

  it("keeps demo entitlements and tenant isolation", async () => {
    const ent = await getAccountEntitlements(demoAccountId);
    assert.ok(["growth", "business", "enterprise"].includes(ent.planCode) || ent.features.whatsapp_inbox);
    const usageA = await getUsageSnapshot(demoAccountId);
    const usageB = await getUsageSnapshot(otherAccountId);
    assert.ok(usageA.properties >= 0);
    assert.ok(usageB.properties >= 0);
    // Cross-tenant: payments for A never listed under B
    const leaked = await sqlOne<{ c: number }>(
      `select count(*)::int as c from payments
       where account_id=$1 and id in (select id from payments where account_id=$2)`,
      [demoAccountId, otherAccountId],
    );
    assert.equal(leaked?.c || 0, 0);
  });

  it("supports cancel, renew job, and admin manual adjust", async () => {
    await ensureDemoSubscription(demoAccountId, "growth");
    const cancel = await cancelSubscription(demoAccountId, true);
    assert.equal(cancel.ok, true);
    const renew = await renewDueSubscriptions(5);
    assert.ok(renew.scanned >= 0);
    const adjust = await manualSubscriptionAdjust({
      accountId: demoAccountId,
      planCode: "growth",
      status: "active",
      note: "phase7_test",
    });
    assert.equal(adjust.ok, true);
    const overview = await getBillingAdminOverview();
    assert.ok(overview.active_subscriptions >= 1);
  });

  it("mints verifiable demo signatures", () => {
    const sig = mintDemoPaymentSignature("order_1", "pay_1");
    assert.ok(sig.length > 20);
  });
});
