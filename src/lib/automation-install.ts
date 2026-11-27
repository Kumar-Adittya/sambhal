import { STANDARD_AUTOMATION_TEMPLATES } from "./automation-templates";
import { sql, sqlOne } from "./db";

/** Ensure every standard automation template exists for an account. */
export async function ensureStandardAutomationRules(accountId: string) {
  for (const t of STANDARD_AUTOMATION_TEMPLATES) {
    const existing = await sqlOne<{ id: string }>(
      `select id from automation_rules where account_id=$1 and template_key=$2`,
      [accountId, t.key],
    );
    if (existing) continue;

    // Migrate older seed rules that used the same trigger+name without template_key
    const legacy = await sqlOne<{ id: string }>(
      `select id from automation_rules
       where account_id=$1 and template_key is null
         and (trigger_key=$2 or name=$3)
       limit 1`,
      [accountId, t.trigger_key, t.name],
    );
    if (legacy) {
      await sql(
        `update automation_rules set
          template_key=$3,
          category=$4,
          description=$5,
          channel=$6,
          name=$7,
          trigger_key=$8,
          wait_hours=$9,
          template_name=$10,
          max_attempts=$11,
          stop_on=$12::text[],
          config=$13::jsonb
         where id=$1 and account_id=$2`,
        [
          legacy.id,
          accountId,
          t.key,
          t.category,
          t.description,
          t.channel,
          t.name,
          t.trigger_key,
          t.wait_hours,
          t.template_name,
          t.max_attempts,
          `{${t.stop_on.join(",")}}`,
          JSON.stringify({
            when_it_runs: t.when_it_runs,
            what_it_does: t.what_it_does,
            sample_message: t.sample_message,
            explanation_steps: t.explanation_steps,
          }),
        ],
      );
      continue;
    }

    await sql(
      `insert into automation_rules
       (account_id, name, trigger_key, wait_hours, template_name, max_attempts, stop_on,
        enabled, template_key, category, description, channel, config)
       values ($1,$2,$3,$4,$5,$6,$7::text[],true,$8,$9,$10,$11,$12::jsonb)`,
      [
        accountId,
        t.name,
        t.trigger_key,
        t.wait_hours,
        t.template_name,
        t.max_attempts,
        `{${t.stop_on.join(",")}}`,
        t.key,
        t.category,
        t.description,
        t.channel,
        JSON.stringify({
          when_it_runs: t.when_it_runs,
          what_it_does: t.what_it_does,
          sample_message: t.sample_message,
          explanation_steps: t.explanation_steps,
        }),
      ],
    );
  }
}

export async function seedDemoAutomationLogs(accountId: string) {
  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from automation_execution_logs where account_id=$1`,
    [accountId],
  );
  if ((count?.c || 0) > 0) return;

  const rules = await sql<{ id: string; template_key: string | null; name: string; trigger_key: string }>(
    `select id, template_key, name, trigger_key from automation_rules where account_id=$1 order by created_at`,
    [accountId],
  );
  if (!rules.length) return;

  const samples = [
    {
      key: "lead_welcome_qualify",
      status: "success",
      lead_name: "Neha Gupta",
      detail: "Welcome + qualification questions delivered",
      message_preview:
        "Hi Neha, thanks for contacting Aura Estates. Looking to buy or rent, and which locality & budget should I match?",
      next_action: "Wait for qualification reply",
      hours_ago: 5,
    },
    {
      key: "enquiry_no_reply_day1",
      status: "success",
      lead_name: "Priya Nair",
      detail: "Day-1 no-reply nudge sent",
      message_preview:
        "Hi Priya, just checking in — I shortlisted a few options in Andheri. Want me to share them?",
      next_action: "Escalate to dealer if still silent after attempt 2",
      hours_ago: 18,
    },
    {
      key: "visit_reminder_2h",
      status: "success",
      lead_name: "Sana Iqbal",
      detail: "Visit reminder delivered 2h before slot",
      message_preview:
        "Reminder: site visit today at 5:00 PM for 2 BHK Bandra. Share live location if you need directions.",
      next_action: "Mark visit completed after meeting",
      hours_ago: 3,
    },
    {
      key: "quotation_no_reply",
      status: "simulated",
      lead_name: "Karan Mehta",
      detail: "Quotation silence nudge simulated (demo WhatsApp)",
      message_preview:
        "Just following up on quotation Q-2026-0001. Happy to revise terms or schedule another visit.",
      next_action: "Dealer may call if no reply in 24h",
      hours_ago: 30,
    },
    {
      key: "hot_lead_dealer_alert",
      status: "success",
      lead_name: "Neha Gupta",
      detail: "Dealer notified of hot lead",
      message_preview: "🔥 Hot lead: Neha Gupta · 9198XXXX · score 72. Call or WhatsApp now.",
      next_action: "Dealer should contact within 15 minutes",
      hours_ago: 6,
    },
    {
      key: "callback_due_reminder",
      status: "skipped",
      lead_name: "Rohit Malhotra",
      detail: "Skipped — human takeover pause active",
      message_preview: null,
      next_action: "Retry when handover pause ends",
      hours_ago: 1,
    },
  ];

  for (const sample of samples) {
    const rule =
      rules.find((r) => r.template_key === sample.key) ||
      rules[0];
    const template = STANDARD_AUTOMATION_TEMPLATES.find((t) => t.key === sample.key);
    await sql(
      `insert into automation_execution_logs
       (account_id, rule_id, status, detail, trigger_event, channel, message_preview,
        lead_name, next_action, explanation, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb, now() - ($11 || ' hours')::interval)`,
      [
        accountId,
        rule.id,
        sample.status,
        sample.detail,
        template?.trigger_key || rule.trigger_key,
        template?.channel || "whatsapp",
        sample.message_preview,
        sample.lead_name,
        sample.next_action,
        JSON.stringify({
          title: template?.name || rule.name,
          summary: template?.what_it_does || sample.detail,
          when_it_runs: template?.when_it_runs,
          steps: template?.explanation_steps || [],
          status_reason: sample.detail,
        }),
        String(sample.hours_ago),
      ],
    );
  }
}
