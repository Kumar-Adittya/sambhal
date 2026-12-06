/**
 * Phase 10 — pricing categories, wallet refund, billing statement, tenant isolation.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  getActivePrice,
  getWhatsAppTemplatePrice,
  whatsappPriceCategory,
} from "@/lib/communications/pricing";
import {
  adjustWallet,
  getWallet,
  refundWallet,
  reserveWallet,
  releaseWallet,
  reserveWalletWithPricing,
} from "@/lib/communications/wallet";
import { getBillingStatement } from "@/lib/communications/billing-reports";

describe("phase 10 billing pricing wallet", () => {
  let accountId = "";
  let otherId = "";

  before(async () => {
    await ensureSeeded();
    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    accountId = rows[0]!.id;
    otherId = rows[1]!.id;
  });

  after(async () => {
    // leave shared seed accounts intact
  });

  it("maps Meta template categories to pricing keys", () => {
    assert.equal(whatsappPriceCategory("MARKETING"), "marketing");
    assert.equal(whatsappPriceCategory("utility"), "utility");
    assert.equal(whatsappPriceCategory("authentication"), "authentication");
    assert.equal(whatsappPriceCategory("unknown"), "template");
  });

  it("resolves whatsapp category prices with template fallback", async () => {
    const utility = await getWhatsAppTemplatePrice({
      accountId,
      metaCategory: "utility",
    });
    assert.ok(utility);
    assert.ok(["utility", "template"].includes(utility.category));

    const marketing = await getActivePrice("whatsapp", "marketing", "IN", accountId);
    assert.ok(marketing);
  });

  it("wallet refund is idempotent and tenant scoped", async () => {
    const key = `p10_refund_${Date.now()}`;
    await adjustWallet({
      accountId,
      amountPaise: 5000,
      idempotencyKey: `p10_credit_${key}`,
      reason: "phase10 test credit",
    });
    const before = await getWallet(accountId);
    const first = await refundWallet({
      accountId,
      amountPaise: 100,
      idempotencyKey: key,
      reason: "phase10 refund test",
    });
    assert.equal(first.ok, true);
    const dup = await refundWallet({
      accountId,
      amountPaise: 100,
      idempotencyKey: key,
      reason: "phase10 refund test",
    });
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);
    const after = await getWallet(accountId);
    assert.equal(after.balancePaise, before.balancePaise + 100);

    const otherBefore = await getWallet(otherId);
    const otherRefund = await refundWallet({
      accountId: otherId,
      amountPaise: 50,
      idempotencyKey: `${key}_other`,
      reason: "other tenant",
    });
    assert.equal(otherRefund.ok, true);
    const otherAfter = await getWallet(otherId);
    assert.equal(otherAfter.balancePaise, otherBefore.balancePaise + 50);
  });

  it("concurrent reserve/release stays non-negative and idempotent", async () => {
    const stamp = Date.now();
    await adjustWallet({
      accountId,
      amountPaise: 10_000,
      idempotencyKey: `p10_conc_credit_${stamp}`,
      reason: "concurrency credit",
    });
    const first = await reserveWallet({
      accountId,
      amountPaise: 200,
      idempotencyKey: `p10_conc_res_${stamp}`,
      reason: "conc a",
    });
    const dup = await reserveWallet({
      accountId,
      amountPaise: 200,
      idempotencyKey: `p10_conc_res_${stamp}`,
      reason: "conc a dup",
    });
    assert.equal(first.ok, true);
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);

    // Parallel distinct keys still succeed without negative balance.
    const parallel = await Promise.all([
      reserveWallet({
        accountId,
        amountPaise: 150,
        idempotencyKey: `p10_conc_res_b_${stamp}`,
        reason: "conc b",
      }),
      reserveWallet({
        accountId,
        amountPaise: 150,
        idempotencyKey: `p10_conc_res_c_${stamp}`,
        reason: "conc c",
      }),
    ]);
    assert.ok(parallel.every((r) => r.ok));
    await releaseWallet({
      accountId,
      amountPaise: 200,
      idempotencyKey: `p10_conc_rel_${stamp}`,
      reason: "release a",
    });
    const wallet = await getWallet(accountId);
    assert.ok(wallet.balancePaise >= 0);
  });

  it("records pricing_id on reserved wallet txn", async () => {
    const price = await getActivePrice("whatsapp", "template", "IN");
    assert.ok(price);
    const stamp = Date.now();
    await adjustWallet({
      accountId,
      amountPaise: 2000,
      idempotencyKey: `p10_price_credit_${stamp}`,
      reason: "pricing credit",
    });
    const reserved = await reserveWalletWithPricing({
      accountId,
      amountPaise: 100,
      idempotencyKey: `p10_price_res_${stamp}`,
      reason: "priced reserve",
      pricingId: price.id,
    });
    assert.equal(reserved.ok, true);
    const row = await sqlOne<{ pricing_id: string | null; type: string }>(
      `select pricing_id, type from wallet_transactions
       where account_id=$1 and idempotency_key=$2`,
      [accountId, `p10_price_res_${stamp}`],
    );
    assert.equal(row?.type, "reserve");
    assert.equal(row?.pricing_id, price.id);
  });

  it("billing statement returns channel usage and wallet summary", async () => {
    const statement = await getBillingStatement({ accountId, limit: 20 });
    assert.ok(statement.wallet);
    assert.ok(Array.isArray(statement.usageByChannel));
    assert.ok(Array.isArray(statement.transactions));
    assert.ok(statement.totals);
    assert.equal(statement.fundingSource, "admin_managed");
  });
});
