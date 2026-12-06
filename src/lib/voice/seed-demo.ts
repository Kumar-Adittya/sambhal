/**
 * Idempotent mock Call Campaign data for demo / pilot tenants.
 * Safe on deploy: no-ops when sample campaigns already exist; never dials PSTN.
 */
import { sql, sqlOne } from "@/lib/db";
import { normalizeVoicePhone, maskPhone } from "@/lib/voice/phone";
import { adjustWallet } from "@/lib/communications/wallet";

const DEMO_AGENT_CAMPAIGN = "[Demo] Agent follow-up queue";
const DEMO_AUTO_CAMPAIGN = "[Demo] Automated property interest";
const DEMO_SCRIPT = "[Demo] Site-visit invitation";
const DEMO_IVR = "[Demo] Press-1 interested IVR";

async function voiceSchemaReady(): Promise<boolean> {
  try {
    await sqlOne(`select 1 from voice_providers where id = 'mock' limit 1`);
    return true;
  } catch {
    return false;
  }
}

async function enableDemoVoiceFeatures(accountId: string) {
  for (const key of [
    "call_campaigns",
    "agent_calling",
    "automated_voice_campaigns",
    "ivr_builder",
    "call_recordings",
    "call_analytics",
  ]) {
    await sql(
      `insert into account_feature_overrides (account_id, feature_key, enabled, reason)
       values ($1,$2,true,'demo_voice_seed')
       on conflict (account_id, feature_key) do update set
         enabled = true,
         reason = coalesce(account_feature_overrides.reason, excluded.reason),
         updated_at = now()`,
      [accountId, key],
    );
  }
}

async function ensureCallChannel(accountId: string) {
  await sql(
    `insert into tenant_channels (account_id, channel, status)
     values ($1,'call','configured')
     on conflict (account_id, channel) do update set
       status = 'configured',
       updated_at = now()`,
    [accountId],
  ).catch(() => undefined);
}

async function ensureDemoWallet(accountId: string, actorUserId: string | null) {
  await adjustWallet({
    accountId,
    amountPaise: 50_000,
    idempotencyKey: `demo_voice_wallet_${accountId}`,
    reason: "demo_voice_seed_credit",
    actorUserId,
  }).catch(() => undefined);
}

/**
 * Seed Call Campaign mock data for one demo account.
 * Returns early if the marker agent campaign already exists.
 */
export async function ensureVoiceDemoData(accountId: string): Promise<{
  seeded: boolean;
  reason?: string;
}> {
  if (!(await voiceSchemaReady())) {
    return { seeded: false, reason: "voice_schema_missing" };
  }

  const existing = await sqlOne<{ id: string }>(
    `select id from voice_campaigns
     where account_id = $1 and name = $2
     limit 1`,
    [accountId, DEMO_AGENT_CAMPAIGN],
  );
  if (existing) return { seeded: false, reason: "already_seeded" };

  const user = await sqlOne<{ id: string }>(
    `select id from portal_users
     where account_id = $1 and active = true
     order by case when role = 'dealer_admin' then 0 else 1 end, created_at asc
     limit 1`,
    [accountId],
  );

  await enableDemoVoiceFeatures(accountId);
  await ensureCallChannel(accountId);
  await ensureDemoWallet(accountId, user?.id || null);

  // Mock provider credential row (no secrets)
  const mockCred = await sqlOne<{ id: string }>(
    `select id from voice_provider_credentials
     where account_id = $1 and provider_id = 'mock' limit 1`,
    [accountId],
  );
  if (!mockCred) {
    await sql(
      `insert into voice_provider_credentials
         (account_id, provider_id, scope, status, public_config, webhook_secret_hint)
       values ($1,'mock','tenant','configured','{"demo":true}'::jsonb,'****DEMO')`,
      [accountId],
    );
  }

  const script = await sqlOne<{ id: string }>(
    `insert into voice_scripts
       (account_id, name, language, introduction, main_message, closing_message, status, tts_enabled)
     values ($1,$2,'en-IN',$3,$4,$5,'approved',true)
     returning id`,
    [
      accountId,
      DEMO_SCRIPT,
      "Hello, this is a demo call from your property advisor.",
      "We have a matching listing for your requirements. Would you like to schedule a site visit this week?",
      "Thank you. Reply or call us back anytime. This was a simulated demo call.",
    ],
  );

  const ivr = await sqlOne<{ id: string }>(
    `insert into voice_ivr_flows (account_id, name, definition, status)
     values ($1,$2,$3::jsonb,'validated')
     returning id`,
    [
      accountId,
      DEMO_IVR,
      JSON.stringify({
        nodes: [
          { id: "start", type: "play", text: "Press 1 if interested, 2 for callback." },
          { id: "collect", type: "collect_dtmf", maxDigits: 1 },
          { id: "end", type: "hangup" },
        ],
        edges: [
          { from: "start", to: "collect" },
          { from: "collect", to: "end" },
        ],
      }),
    ],
  );

  // Consent + phone_consent on existing leads (fictional demo numbers)
  const leads = await sql<{ id: string; mobile: string | null; name: string | null }>(
    `select id, mobile, name from leads
     where account_id = $1 and mobile is not null
     order by created_at asc
     limit 12`,
    [accountId],
  );

  for (const lead of leads) {
    const phone = normalizeVoicePhone(lead.mobile);
    if (!phone) continue;
    await sql(`update leads set phone_consent = true where id = $1 and account_id = $2`, [
      lead.id,
      accountId,
    ]).catch(() => undefined);
    await sql(
      `insert into voice_consent_records
         (account_id, lead_id, phone, lawful_basis, source, granted, evidence)
       values ($1,$2,$3,'consent','demo_voice_seed',true,'{"demo":true}'::jsonb)`,
      [accountId, lead.id, phone],
    ).catch(() => undefined);
  }

  const agentCampaign = await sqlOne<{ id: string }>(
    `insert into voice_campaigns (
       account_id, name, description, objective, mode, status, timezone,
       calling_hours, daily_call_limit, max_concurrent, max_attempts,
       retry_interval_minutes, assignment_strategy, script_id, provider_id,
       approved_at, approved_by_user_id, estimated_cost_paise, audience_summary,
       options, created_by_user_id
     ) values (
       $1,$2,$3,$4,'agent_assisted','RUNNING','Asia/Kolkata',
       $5::jsonb,200,3,2,60,'manual',$6,'mock',
       now(),$7,1400,$8::jsonb,$9::jsonb,$7
     ) returning id`,
    [
      accountId,
      DEMO_AGENT_CAMPAIGN,
      "Sample agent-assisted queue for portal walkthroughs. Mock provider only — no PSTN.",
      "follow_up",
      JSON.stringify({ start: "00:00", end: "23:59", days: [0, 1, 2, 3, 4, 5, 6] }),
      script?.id || null,
      user?.id || null,
      JSON.stringify({ total: Math.min(leads.length, 8), eligible: Math.min(leads.length, 8) }),
      JSON.stringify({ demo: true, provider: "mock" }),
    ],
  );

  const autoCampaign = await sqlOne<{ id: string }>(
    `insert into voice_campaigns (
       account_id, name, description, objective, mode, status, timezone,
       calling_hours, daily_call_limit, max_concurrent, max_attempts,
       retry_interval_minutes, assignment_strategy, script_id, ivr_flow_id, provider_id,
       approved_at, approved_by_user_id, estimated_cost_paise, audience_summary,
       options, created_by_user_id
     ) values (
       $1,$2,$3,$4,'automated','READY','Asia/Kolkata',
       $5::jsonb,100,2,2,90,'manual',$6,$7,'mock',
       now(),$8,700,$9::jsonb,$10::jsonb,$8
     ) returning id`,
    [
      accountId,
      DEMO_AUTO_CAMPAIGN,
      "Sample automated campaign (mock). Dispatch stays local — no Exotel dials.",
      "nurture",
      JSON.stringify({ start: "09:00", end: "19:00", days: [1, 2, 3, 4, 5, 6] }),
      script?.id || null,
      ivr?.id || null,
      user?.id || null,
      JSON.stringify({ total: Math.min(leads.length, 4), eligible: Math.min(leads.length, 4) }),
      JSON.stringify({ demo: true, provider: "mock" }),
    ],
  );

  if (agentCampaign?.id) {
    await sql(
      `insert into voice_campaign_audiences
         (account_id, campaign_id, source_type, total_matched, total_eligible, total_excluded)
       values ($1,$2,'selected_leads',$3,$3,0)`,
      [accountId, agentCampaign.id, Math.min(leads.length, 8)],
    );

    if (user?.id) {
      await sql(
        `insert into voice_agent_assignments (account_id, campaign_id, user_id, active)
         values ($1,$2,$3,true)
         on conflict (campaign_id, user_id) do nothing`,
        [accountId, agentCampaign.id, user.id],
      );
    }

    const agentLeads = leads.slice(0, 8);
    for (let i = 0; i < agentLeads.length; i++) {
      const lead = agentLeads[i]!;
      const phone = normalizeVoicePhone(lead.mobile);
      if (!phone) continue;
      const status =
        i === 0 ? "COMPLETED" : i === 1 ? "NO_ANSWER" : i === 2 ? "PENDING" : i < 5 ? "QUEUED" : "PENDING";
      const recipient = await sqlOne<{ id: string }>(
        `insert into voice_campaign_recipients
           (account_id, campaign_id, lead_id, name, phone, phone_normalized, status,
            consent_verified_at, attempts)
         values ($1,$2,$3,$4,$5,$6,$7,now(),$8)
         on conflict (campaign_id, phone_normalized) do nothing
         returning id`,
        [
          accountId,
          agentCampaign.id,
          lead.id,
          lead.name || "Demo lead",
          lead.mobile,
          phone,
          status,
          status === "COMPLETED" || status === "NO_ANSWER" ? 1 : 0,
        ],
      );

      if ((status === "COMPLETED" || status === "NO_ANSWER") && recipient?.id) {
        const call = await sqlOne<{ id: string }>(
          `insert into voice_calls (
             account_id, campaign_id, recipient_id, lead_id, provider_id, provider_call_id,
             idempotency_key, direction, status, agent_user_id, to_masked,
             duration_seconds, connected_seconds, cost_paise, started_at, answered_at, ended_at, meta
           ) values (
             $1,$2,$3,$4,'mock',$5,$6,'outbound',$7,$8,$9,
             $10,$11,140,now() - interval '2 hours', $12, now() - interval '1 hour 55 minutes',
             $13::jsonb
           ) returning id`,
          [
            accountId,
            agentCampaign.id,
            recipient.id,
            lead.id,
            `MOCK_DEMO_${accountId.slice(0, 8)}_${i}`,
            `demo_voice_call_${accountId}_${i}`,
            status,
            user?.id || null,
            maskPhone(phone, false),
            status === "COMPLETED" ? 95 : 18,
            status === "COMPLETED" ? 80 : 0,
            status === "COMPLETED" ? new Date(Date.now() - 2 * 3600 * 1000 + 15_000).toISOString() : null,
            JSON.stringify({ demo: true, simulated: true }),
          ],
        );

        if (call?.id) {
          await sql(
            `update voice_campaign_recipients set last_call_id = $2 where id = $1`,
            [recipient.id, call.id],
          );
          await sql(
            `insert into voice_call_events (account_id, call_id, event_type, payload, provider_event_id)
             values ($1,$2,'status',$3::jsonb,$4)`,
            [
              accountId,
              call.id,
              JSON.stringify({ status, demo: true }),
              `demo_evt_${call.id}`,
            ],
          );
          if (status === "COMPLETED") {
            await sql(
              `insert into voice_call_dispositions
                 (account_id, call_id, recipient_id, lead_id, agent_user_id, disposition, notes)
               values ($1,$2,$3,$4,$5,'interested',$6)`,
              [
                accountId,
                call.id,
                recipient.id,
                lead.id,
                user?.id || null,
                "Demo disposition — lead asked for Saturday visit.",
              ],
            );
            await sql(
              `insert into voice_followups
                 (account_id, call_id, lead_id, agent_user_id, due_at, notes, status)
               values ($1,$2,$3,$4,now() + interval '2 days',$5,'open')`,
              [
                accountId,
                call.id,
                lead.id,
                user?.id || null,
                "Demo follow-up: confirm site visit slot.",
              ],
            );
            await sql(
              `insert into voice_call_recordings
                 (account_id, call_id, provider_url, duration_seconds, consent_disclosed)
               values ($1,$2,'mock://demo-recording',80,true)`,
              [accountId, call.id],
            );
            await sql(
              `insert into voice_usage_records
                 (account_id, call_id, campaign_id, provider_id, units, unit_label,
                  provider_paise, platform_paise, tax_paise, total_paise)
               values ($1,$2,$3,'mock',1,'attempt',100,40,25,165)`,
              [accountId, call.id, agentCampaign.id],
            );
          }
        }
      }
    }
  }

  if (autoCampaign?.id) {
    await sql(
      `insert into voice_campaign_audiences
         (account_id, campaign_id, source_type, total_matched, total_eligible, total_excluded)
       values ($1,$2,'selected_leads',$3,$3,0)`,
      [accountId, autoCampaign.id, Math.min(leads.length, 4)],
    );
    for (const lead of leads.slice(0, 4)) {
      const phone = normalizeVoicePhone(lead.mobile);
      if (!phone) continue;
      await sql(
        `insert into voice_campaign_recipients
           (account_id, campaign_id, lead_id, name, phone, phone_normalized, status, consent_verified_at)
         values ($1,$2,$3,$4,$5,$6,'PENDING',now())
         on conflict (campaign_id, phone_normalized) do nothing`,
        [accountId, autoCampaign.id, lead.id, lead.name || "Demo lead", lead.mobile, phone],
      );
    }
  }

  // Lightweight certification evidence so admin voice page is not empty on demo.
  await sql(
    `insert into voice_certification_evidence
       (evidence_key, category, status, title, detail, simulated, provider_id)
     values
       ('automated_voice_suite','automated_test','AUTOMATED_TESTED','Demo automated suite marker',
        '{"note":"Seeded for demo UI; not a live certification"}'::jsonb,true,'mock')
     on conflict (evidence_key) do nothing`,
  ).catch(() => undefined);

  return { seeded: true };
}

/** Ensure all demo accounts have Call Campaign mock data (idempotent). */
export async function ensureVoiceDemoForDemoAccounts() {
  if (!(await voiceSchemaReady())) return { ok: false as const, reason: "voice_schema_missing" };

  const accounts = await sql<{ id: string; slug: string }>(
    `select id, slug from accounts where is_demo = true order by created_at asc`,
  );
  const results: { slug: string; seeded: boolean; reason?: string }[] = [];
  for (const a of accounts) {
    const r = await ensureVoiceDemoData(a.id);
    results.push({ slug: a.slug, ...r });
  }
  return { ok: true as const, results };
}
