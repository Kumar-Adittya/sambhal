import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { fireAutomationTrigger } from "@/lib/automations/engine";
import { leadHasWhatsAppConsent } from "@/lib/automations/welcome";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";

/**
 * After visit create/update — enqueue automations and optional authorized customer messages.
 */
export async function onVisitScheduled(input: {
  accountId: string;
  visitId: string;
  demo?: boolean;
}) {
  await ensureSeeded();
  const visit = await sqlOne<{
    id: string;
    lead_id: string | null;
    customer_name: string;
    customer_phone: string;
    scheduled_at: string;
    confirmation_sent_at: string | null;
    listing_id: string | null;
  }>(`select * from visits where account_id=$1 and id=$2`, [input.accountId, input.visitId]);
  if (!visit) return { ok: false as const, error: "not_found" };

  await fireAutomationTrigger({
    accountId: input.accountId,
    triggerKey: "site_visit_scheduled",
    leadId: visit.lead_id,
    visitId: visit.id,
    demo: input.demo,
    payload: { scheduled_at: visit.scheduled_at },
  });

  // Agent notification (always in-app)
  await sql(
    `insert into automation_execution_logs
      (account_id, status, detail, trigger_event, channel)
     values ($1,'success',$2,'site_visit_scheduled','internal')`,
    [
      input.accountId,
      `Agent notified: visit for ${visit.customer_name} at ${visit.scheduled_at}`,
    ],
  );

  // Customer confirmation only with consent
  let confirmation: "skipped" | "demo_simulated" | "sent" | "failed" = "skipped";
  if (!visit.confirmation_sent_at) {
    let consent = false;
    if (visit.lead_id) {
      const lead = await sqlOne<{ consent: boolean; whatsapp_consent: boolean | null }>(
        `select consent, whatsapp_consent from leads where account_id=$1 and id=$2`,
        [input.accountId, visit.lead_id],
      );
      consent = leadHasWhatsAppConsent(lead || {});
    }
    if (consent) {
      const listing = visit.listing_id
        ? await sqlOne<{ title: string }>(
            `select title from listings where id=$1 and account_id=$2`,
            [visit.listing_id, input.accountId],
          )
        : null;
      const body = `Hello ${visit.customer_name},\n\nYour site visit for ${listing?.title || "the property"} is confirmed for ${new Date(visit.scheduled_at).toLocaleString()}.\n\nReply STOP to opt out.`;
      const send = await sendWhatsAppText({
        accountId: input.accountId,
        toWaId: visit.customer_phone,
        body,
        forceDemo: input.demo,
      });
      if (send.ok) {
        confirmation = send.simulated ? "demo_simulated" : "sent";
        await sql(
          `update visits set confirmation_sent_at=now() where account_id=$1 and id=$2`,
          [input.accountId, visit.id],
        );
      } else {
        confirmation = "failed";
      }
    }
  }

  return { ok: true as const, confirmation };
}

export async function onVisitCompleted(input: {
  accountId: string;
  visitId: string;
  outcome?: string | null;
  feedback?: string | null;
  demo?: boolean;
}) {
  await ensureSeeded();
  const visit = await sqlOne<{
    id: string;
    lead_id: string | null;
    customer_name: string;
  }>(`select * from visits where account_id=$1 and id=$2`, [input.accountId, input.visitId]);
  if (!visit) return { ok: false as const, error: "not_found" };

  if (input.feedback != null) {
    await sql(`update visits set feedback=$3 where account_id=$1 and id=$2`, [
      input.accountId,
      visit.id,
      input.feedback,
    ]);
  }

  await fireAutomationTrigger({
    accountId: input.accountId,
    triggerKey: "site_visit_completed",
    leadId: visit.lead_id,
    visitId: visit.id,
    demo: input.demo,
    payload: { outcome: input.outcome || null },
  });

  // Post-visit follow-up quotation hint (internal)
  await sql(
    `insert into automation_execution_logs
      (account_id, status, detail, trigger_event, channel, lead_name)
     values ($1,'success',$2,'site_visit_completed','internal',$3)`,
    [
      input.accountId,
      "Post-visit: consider generating a quotation follow-up",
      visit.customer_name,
    ],
  );

  return { ok: true as const };
}

export async function sendVisitReminders(accountId: string, withinHours = 2) {
  await ensureSeeded();
  const visits = await sql<{
    id: string;
    lead_id: string | null;
    customer_name: string;
    customer_phone: string;
    scheduled_at: string;
    listing_id: string | null;
  }>(
    `select * from visits
     where account_id=$1 and status='scheduled'
       and reminder_sent_at is null
       and scheduled_at > now()
       and scheduled_at <= now() + ($2 || ' hours')::interval`,
    [accountId, String(withinHours)],
  );

  let sent = 0;
  let skipped = 0;
  for (const visit of visits) {
    let consent = false;
    if (visit.lead_id) {
      const lead = await sqlOne<{ consent: boolean; whatsapp_consent: boolean | null }>(
        `select consent, whatsapp_consent from leads where account_id=$1 and id=$2`,
        [accountId, visit.lead_id],
      );
      consent = leadHasWhatsAppConsent(lead || {});
    }
    if (!consent) {
      skipped += 1;
      continue;
    }
    const body = `Reminder: site visit for ${visit.customer_name} at ${new Date(visit.scheduled_at).toLocaleString()}.`;
    const result = await sendWhatsAppText({
      accountId,
      toWaId: visit.customer_phone,
      body,
    });
    if (result.ok) {
      await sql(
        `update visits set reminder_sent_at=now() where account_id=$1 and id=$2`,
        [accountId, visit.id],
      );
      sent += 1;
    }
    await fireAutomationTrigger({
      accountId,
      triggerKey: "visit_reminder",
      leadId: visit.lead_id,
      visitId: visit.id,
      payload: { delivery: result.delivery_status },
    });
  }
  return { candidates: visits.length, sent, skipped };
}
