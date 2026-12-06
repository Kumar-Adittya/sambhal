import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { setTenantFeatureOverride } from "@/lib/billing/tenant-entitlements";
import {
  approveVoiceCampaign,
  createVoiceCampaign,
  materializeVoiceAudience,
} from "@/lib/voice/campaigns";
import { recordVoiceConsent } from "@/lib/voice/compliance";
import { dispatchVoiceCampaignBatch } from "@/lib/voice/engine";
import { claimNextRecipient, initiateAgentClickToCall, saveDisposition } from "@/lib/voice/agent-queue";
import { adjustWallet } from "@/lib/communications/wallet";

async function seedTenant() {
  await ensureSeeded();
  const account = await sqlOne<{ id: string }>(
    `select id from accounts order by created_at asc limit 1`,
  );
  assert.ok(account?.id, "seed account required");
  const user = await sqlOne<{ id: string }>(
    `select id from portal_users where account_id = $1 limit 1`,
    [account.id],
  );
  assert.ok(user?.id, "seed user required");

  for (const key of [
    "call_campaigns",
    "agent_calling",
    "automated_voice_campaigns",
    "ivr_builder",
    "call_analytics",
  ]) {
    await setTenantFeatureOverride({
      accountId: account.id,
      featureKey: key,
      mode: "enabled",
      enabled: true,
      actorUserId: user.id,
      reason: "voice_test",
    });
  }

  const lead = await sqlOne<{ id: string; mobile: string | null }>(
    `insert into leads (account_id, name, mobile, phone_consent, status, source)
     values ($1, 'Voice Test Lead', '9988776655', true, 'new', 'test')
     returning id, mobile`,
    [account.id],
  );
  assert.ok(lead?.id);
  await recordVoiceConsent({
    accountId: account.id,
    phone: lead.mobile || "9988776655",
    granted: true,
    leadId: lead.id,
    source: "test",
  });

  await adjustWallet({
    accountId: account.id,
    amountPaise: 100_000,
    idempotencyKey: `voice_test_credit_${account.id}`,
    reason: "voice_integration_test_credit",
    actorUserId: user.id,
  });

  return { accountId: account.id, userId: user.id, leadId: lead.id };
}

describe("voice campaign integration", () => {
  let accountId = "";
  let userId = "";
  let leadId = "";

  before(async () => {
    const seeded = await seedTenant();
    accountId = seeded.accountId;
    userId = seeded.userId;
    leadId = seeded.leadId;
  });

  it("creates agent campaign, audience, approve, claim, mock call, disposition", async () => {
    const campaign = await createVoiceCampaign({
      accountId,
      userId,
      name: `Voice Agent ${Date.now()}`,
      mode: "agent_assisted",
      providerId: "mock",
      callingHours: { start: "00:00", end: "23:59", days: [0, 1, 2, 3, 4, 5, 6] },
    });
    assert.ok(campaign?.id);

    const summary = await materializeVoiceAudience({
      accountId,
      campaignId: String(campaign.id),
      sourceType: "selected_leads",
      leadIds: [leadId],
    });
    assert.ok(summary.eligible >= 1);

    const approved = await approveVoiceCampaign(accountId, String(campaign.id), userId);
    assert.ok(approved?.approved_at);
    await sql(
      `update voice_campaigns set status = 'RUNNING' where id = $1`,
      [campaign.id],
    );

    const recipient = await claimNextRecipient({
      accountId,
      userId,
      campaignId: String(campaign.id),
    });
    assert.ok(recipient?.id);

    const call = await initiateAgentClickToCall({
      accountId,
      userId,
      recipientId: String(recipient.id),
      agentNumber: "919900001111",
    });
    assert.ok(call.callId);
    assert.equal(call.simulated, true);

    const disp = await saveDisposition({
      accountId,
      userId,
      callId: call.callId,
      disposition: "interested",
      notes: "integration test",
    });
    assert.equal(disp.ok, true);

    const activity = await sqlOne<{ id: string }>(
      `select id from lead_activities
       where account_id = $1 and lead_id = $2 and activity_type = 'voice_call'
       order by created_at desc limit 1`,
      [accountId, leadId],
    );
    assert.ok(activity?.id);
  });

  it("runs automated mock dispatch without live PSTN", async () => {
    const campaign = await createVoiceCampaign({
      accountId,
      userId,
      name: `Voice Auto ${Date.now()}`,
      mode: "automated",
      providerId: "mock",
      callingHours: { start: "00:00", end: "23:59", days: [0, 1, 2, 3, 4, 5, 6] },
    });
    await materializeVoiceAudience({
      accountId,
      campaignId: String(campaign!.id),
      sourceType: "selected_leads",
      leadIds: [leadId],
    });
    await approveVoiceCampaign(accountId, String(campaign!.id), userId);
    await sql(`update voice_campaigns set status = 'READY' where id = $1`, [campaign!.id]);

    process.env.VOICE_PROVIDER_MODE = "mock";
    const result = await dispatchVoiceCampaignBatch(5);
    assert.equal(result.skipped, false);
  });
});
