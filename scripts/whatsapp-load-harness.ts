/**
 * Phase 12 — repeatable WhatsApp/comms load harness (mock only).
 * Does not send real Meta messages. Records measured timings.
 *
 * Usage:
 *   env -u DATABASE_URL LOAD_WEBHOOKS=500 LOAD_CAMPAIGN=200 tsx scripts/whatsapp-load-harness.ts
 */
import { performance } from "node:perf_hooks";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  beginWebhookEvent,
  buildProviderEventId,
  completeWebhookEvent,
  hashWebhookPayload,
} from "@/lib/whatsapp/webhook-events";
import { getWallet, adjustWallet, reserveWallet, releaseWallet } from "@/lib/communications/wallet";

async function main() {
  const webhooks = Math.min(5000, Math.max(10, Number(process.env.LOAD_WEBHOOKS || 200)));
  const walletOps = Math.min(2000, Math.max(10, Number(process.env.LOAD_WALLET || 100)));
  await ensureSeeded();
  const account = await sqlOne<{ id: string }>(
    `select id from accounts order by created_at asc limit 1`,
  );
  if (!account) throw new Error("no_account");

  const hash = hashWebhookPayload(`load-${Date.now()}`);
  const t0 = performance.now();
  let webhookOk = 0;
  let webhookDup = 0;
  for (let i = 0; i < webhooks; i++) {
    const providerEventId = buildProviderEventId({
      messageId: `wamid.LOAD_${Date.now()}_${i}`,
    });
    const begun = await beginWebhookEvent({
      accountId: account.id,
      providerEventId,
      payloadHash: hash,
      detail: { harness: true },
    });
    if (!begun) continue;
    if (begun.duplicate) {
      webhookDup += 1;
      continue;
    }
    await completeWebhookEvent({ id: begun.id, status: "processed" });
    webhookOk += 1;
  }
  const webhookMs = performance.now() - t0;

  await adjustWallet({
    accountId: account.id,
    amountPaise: walletOps * 50 + 10_000,
    idempotencyKey: `load_wallet_credit_${Date.now()}`,
    reason: "load harness credit",
  });
  const t1 = performance.now();
  let reserved = 0;
  for (let i = 0; i < walletOps; i++) {
    const key = `load_wallet_res_${Date.now()}_${i}`;
    const r = await reserveWallet({
      accountId: account.id,
      amountPaise: 10,
      idempotencyKey: key,
      reason: "load harness reserve",
    });
    if (r.ok) {
      reserved += 1;
      await releaseWallet({
        accountId: account.id,
        amountPaise: 10,
        idempotencyKey: `load_wallet_rel_${Date.now()}_${i}`,
        reason: "load harness release",
      });
    }
  }
  const walletMs = performance.now() - t1;
  const wallet = await getWallet(account.id);

  const report = {
    environment: "local_pglite_mock",
    measured_at: new Date().toISOString(),
    webhooks: {
      requested: webhooks,
      processed: webhookOk,
      duplicates: webhookDup,
      duration_ms: Math.round(webhookMs),
      per_sec: Number(((webhookOk / webhookMs) * 1000).toFixed(2)),
    },
    wallet: {
      operations: walletOps,
      reserved,
      duration_ms: Math.round(walletMs),
      balance_paise: wallet.balancePaise,
      per_sec: Number(((reserved / walletMs) * 1000).toFixed(2)),
    },
    claim: "Measured local mock harness only — not 10k live Meta readiness.",
  };

  console.log(JSON.stringify(report, null, 2));
  await sql(`delete from wa_webhook_events where detail->>'harness' = 'true'`).catch(
    () => undefined,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
