/**
 * Simulated 10k-recipient load harness (mock providers only).
 * Does not send real SMS/email/WhatsApp.
 *
 * Usage:
 *   COMMUNICATIONS_PROVIDER_MODE=mock npx tsx scripts/communications-load-sim.ts
 */
import { dispatchQueuedCampaign } from "../src/lib/communications/dispatch";
import { adjustWallet, getWallet } from "../src/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "../src/lib/db";

async function main() {
  process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
  const target = Number(process.env.LOAD_RECIPIENTS || 10000);
  const batch = Number(process.env.LOAD_BATCH || 50);
  await ensureSeeded();
  const account = await sqlOne<{ id: string }>(
    `select id from accounts where slug = 'aura-estates'`,
  );
  if (!account) throw new Error("seed account missing");

  await adjustWallet({
    accountId: account.id,
    amountPaise: 50_000_000,
    idempotencyKey: `load-credit-${Date.now()}`,
    reason: "load test credit",
  });

  const campaign = await sqlOne<{ id: string }>(
    `insert into marketing_campaigns (
       account_id, name, source, campaign_key, channel, status, message_body,
       scheduled_at, started_at, skip_no_consent
     ) values ($1,'Load sim','sms',$2,'sms','sending','Load {{name}}', now(), now(), false)
     returning id`,
    [account.id, `load_${Date.now()}`],
  );
  if (!campaign) throw new Error("campaign create failed");

  const t0 = Date.now();
  const values: unknown[] = [];
  const placeholders: string[] = [];
  for (let i = 0; i < target; i++) {
    const p = values.length;
    placeholders.push(
      `($${p + 1},$${p + 2},$${p + 3},$${p + 4},$${p + 5},'queued')`,
    );
    values.push(
      account.id,
      campaign.id,
      `Load User ${i}`,
      `9198${String(10000000 + i).slice(0, 8)}`,
      `load${i}@example.com`,
    );
    if (placeholders.length >= 200) {
      await sql(
        `insert into campaign_audience (account_id, campaign_id, name, phone, email, status)
         values ${placeholders.join(",")}`,
        values,
      );
      values.length = 0;
      placeholders.length = 0;
    }
  }
  if (placeholders.length) {
    await sql(
      `insert into campaign_audience (account_id, campaign_id, name, phone, email, status)
       values ${placeholders.join(",")}`,
      values,
    );
  }
  await sql(
    `insert into communication_preferences (account_id, mobile, sms_opt_in)
     select account_id, phone, true
     from campaign_audience
     where campaign_id = $1 and phone is not null
     on conflict (account_id, mobile) do update set sms_opt_in = true, updated_at = now()`,
    [campaign.id],
  );
  const audienceMs = Date.now() - t0;

  const t1 = Date.now();
  let accepted = 0;
  let skipped = 0;
  let failed = 0;
  let loops = 0;
  for (;;) {
    const result = await dispatchQueuedCampaign(account.id, campaign.id, batch);
    loops += 1;
    accepted += Number(result.accepted || 0);
    skipped += Number(result.skipped || 0);
    failed += Number(result.failed || 0);
    const processed = Number(result.processed || 0);
    if (!processed || result.blocked) break;
    if (loops > Math.ceil(target / batch) + 5) break;
  }
  const dispatchMs = Date.now() - t1;
  const wallet = await getWallet(account.id);
  const simulated = await sqlOne<{ c: number }>(
    `select count(*)::int as c from campaign_messages
     where campaign_id=$1 and simulated=true and billing_state='not_billable'`,
    [campaign.id],
  );

  console.log(
    JSON.stringify(
      {
        recipients: target,
        audience_prep_ms: audienceMs,
        dispatch_ms: dispatchMs,
        loops,
        accepted,
        skipped,
        failed,
        simulated_not_billable: simulated?.c || 0,
        wallet_balance_paise: wallet.balancePaise,
        note: "Mock only. Simulated messages must not reduce wallet below starting credit minus zero billable.",
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
