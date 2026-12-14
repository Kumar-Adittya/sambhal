import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDefaultBrand } from "@/lib/brands";
import { normalizeLeadSource } from "@/lib/crm/lead-statuses";
import { recordConsent } from "@/lib/privacy/consent";
import {
  conversationAllowsBot,
  generateBotReply,
} from "@/lib/whatsapp/bot";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";

/** Upsert a CRM lead from an inbound WhatsApp conversation. */
export async function upsertLeadFromWhatsApp(input: {
  accountId: string;
  waId: string;
  customerName?: string | null;
  message?: string | null;
  conversationId?: string | null;
}) {
  await ensureSeeded();
  const mobile = input.waId.replace(/\D/g, "");
  if (mobile.length < 10) return null;

  const existing = await sqlOne<{ id: string }>(
    `select id from leads
     where account_id=$1 and regexp_replace(mobile, '\\D', '', 'g')=$2
     order by created_at desc limit 1`,
    [input.accountId, mobile],
  );

  if (existing?.id) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'whatsapp_message',$3)`,
      [
        input.accountId,
        existing.id,
        input.message
          ? `WhatsApp inbound: ${input.message.slice(0, 240)}`
          : "WhatsApp inbound message",
      ],
    );
    if (input.conversationId) {
      await sql(
        `update conversations set lead_id=coalesce(lead_id,$3::uuid) where account_id=$1 and id=$2`,
        [input.accountId, input.conversationId, existing.id],
      );
    }
    return existing;
  }

  const brand = await getDefaultBrand(input.accountId);
  const lead = await sqlOne<{ id: string }>(
    `insert into leads (
       account_id, name, mobile, whatsapp_number, source, source_channel,
       status, priority, consent, whatsapp_consent, brand_id, message
     ) values ($1,$2,$3,$3,$4,$4,'new','medium',true,true,$5,$6)
     returning id`,
    [
      input.accountId,
      input.customerName || `WhatsApp ${mobile.slice(-4)}`,
      mobile,
      normalizeLeadSource("whatsapp"),
      brand?.id ?? null,
      input.message || null,
    ],
  );

  if (lead?.id) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'created','Lead captured from WhatsApp')`,
      [input.accountId, lead.id],
    );
    await recordConsent({
      accountId: input.accountId,
      leadId: lead.id,
      mobile,
      purpose: "property_enquiry",
      channel: "whatsapp",
      granted: true,
      source: "whatsapp_inbound",
    });
    if (input.conversationId) {
      await sql(
        `update conversations set lead_id=$3 where account_id=$1 and id=$2`,
        [input.accountId, input.conversationId, lead.id],
      );
    }
  }
  return lead;
}

async function sendAutomatedReply(input: {
  accountId: string;
  conversationId: string;
  toWaId: string;
  text: string;
  forceDemo?: boolean;
  connectionId?: string | null;
  phoneNumberId?: string | null;
  escalate?: boolean;
}) {
  const send = await sendWhatsAppText({
    accountId: input.accountId,
    toWaId: input.toWaId,
    body: input.text,
    forceDemo: input.forceDemo,
    connectionId: input.connectionId,
    phoneNumberId: input.phoneNumberId,
  });

  await sql(
    `insert into conversation_messages
       (conversation_id, account_id, direction, body, is_automated,
        delivery_status, provider_message_id, error_message)
     values ($1,$2,'outbound',$3,true,$4,$5,$6)`,
    [
      input.conversationId,
      input.accountId,
      input.text,
      send.delivery_status,
      send.ok && "provider_message_id" in send ? send.provider_message_id : null,
      send.ok ? null : "error" in send ? send.error : null,
    ],
  );
  await sql(
    `update conversations set last_message_at=now() where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId],
  );

  return {
    skipped: false as const,
    reply: input.text,
    escalate: Boolean(input.escalate),
    delivery_status: send.delivery_status,
  };
}

/** Auto-reply when bot is active; no-op during HUMAN_TAKEOVER. */
export async function maybeAutoBotReply(input: {
  accountId: string;
  accountSlug: string;
  conversationId: string;
  leadId?: string | null;
  customerText: string;
  toWaId: string;
  forceDemo?: boolean;
  /** Phase 5/8: route bot replies through the inbound connection/phone. */
  connectionId?: string | null;
  phoneNumberId?: string | null;
}) {
  await ensureSeeded();
  const allowed = await conversationAllowsBot(input.accountId, input.conversationId);
  if (!allowed) {
    return { skipped: true as const, reason: "human_takeover" as const };
  }

  // Prefer conversation-bound line when caller did not pass connection hints.
  let connectionId = input.connectionId ?? null;
  let phoneNumberId = input.phoneNumberId ?? null;
  if (!connectionId || !phoneNumberId) {
    const bound = await sqlOne<{
      wa_connection_id: string | null;
      wa_phone_number_id: string | null;
    }>(
      `select wa_connection_id, wa_phone_number_id from conversations
       where account_id=$1 and id=$2`,
      [input.accountId, input.conversationId],
    );
    connectionId = connectionId || bound?.wa_connection_id || null;
    phoneNumberId = phoneNumberId || bound?.wa_phone_number_id || null;
  }

  const recent = await sql<{ direction: string; body: string }>(
    `select direction, body from conversation_messages
     where account_id=$1 and conversation_id=$2
     order by created_at desc limit 8`,
    [input.accountId, input.conversationId],
  );

  const { assignConversation, getOutsideHoursReply } = await import(
    "@/lib/whatsapp/agent-routing"
  );

  // Outside working hours → configured offline message (no agent assign).
  const outsideHoursText = await getOutsideHoursReply(input.accountId);
  if (outsideHoursText) {
    return sendAutomatedReply({
      accountId: input.accountId,
      conversationId: input.conversationId,
      toWaId: input.toWaId,
      forceDemo: input.forceDemo,
      connectionId,
      phoneNumberId,
      text: outsideHoursText,
      escalate: false,
    });
  }

  // Auto-assign to a checked-in agent when the thread is still unassigned.
  const convState = await sqlOne<{ assigned_to_user_id: string | null }>(
    `select assigned_to_user_id from conversations where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId],
  );

  let queueFallback: string | null = null;
  if (!convState?.assigned_to_user_id) {
    const routed = await assignConversation({
      accountId: input.accountId,
      conversationId: input.conversationId,
      leadId: input.leadId,
    });
    if (!routed.assigned && "fallback_message" in routed && routed.fallback_message) {
      queueFallback = String(routed.fallback_message);
    }
  }

  // No checked-in agents (checkout / break / capacity) → queue fallback.
  if (queueFallback) {
    return sendAutomatedReply({
      accountId: input.accountId,
      conversationId: input.conversationId,
      toWaId: input.toWaId,
      forceDemo: input.forceDemo,
      connectionId,
      phoneNumberId,
      text: queueFallback,
      escalate: false,
    });
  }

  const reply = await generateBotReply({
    accountId: input.accountId,
    accountSlug: input.accountSlug,
    conversationId: input.conversationId,
    leadId: input.leadId,
    customerText: input.customerText,
    recentMessages: recent.reverse(),
  });

  if (!reply.ok) {
    return { skipped: true as const, reason: reply.reason };
  }

  if (reply.escalate) {
    await sql(
      `update conversations set
         control_mode='HUMAN_TAKEOVER',
         status='human',
         inbox_status='pending',
         takeover_reason='bot_escalation',
         takeover_at=now()
       where account_id=$1 and id=$2`,
      [input.accountId, input.conversationId],
    );
    await sql(
      `insert into conversation_handovers
         (account_id, conversation_id, from_mode, to_mode, reason)
       values ($1,$2,'BOT_ACTIVE','HUMAN_TAKEOVER','bot_escalation')`,
      [input.accountId, input.conversationId],
    );
  }

  return sendAutomatedReply({
    accountId: input.accountId,
    conversationId: input.conversationId,
    toWaId: input.toWaId,
    forceDemo: input.forceDemo,
    connectionId,
    phoneNumberId,
    text: reply.text,
    escalate: reply.escalate,
  });
}
