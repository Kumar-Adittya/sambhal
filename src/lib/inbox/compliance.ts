import { ensureSeeded, sqlOne } from "@/lib/db";
import { leadHasWhatsAppConsent } from "@/lib/automations/welcome";
import { isWaOptedOut } from "@/lib/whatsapp/cloud-api";

const CARE_WINDOW_MS = 24 * 60 * 60 * 1000;

export type InboxSendGate =
  | { ok: true; withinCareWindow: boolean; lastInboundAt: string | null }
  | { ok: false; error: string; code: string; lastInboundAt?: string | null };

export async function getLastInboundAt(accountId: string, conversationId: string) {
  await ensureSeeded();
  const row = await sqlOne<{ created_at: string }>(
    `select created_at from conversation_messages
     where account_id=$1 and conversation_id=$2 and direction='inbound'
     order by created_at desc
     limit 1`,
    [accountId, conversationId],
  );
  return row?.created_at ?? null;
}

export function isWithinCareWindow(lastInboundAt: string | null, now = Date.now()) {
  if (!lastInboundAt) return false;
  const ts = new Date(lastInboundAt).getTime();
  if (Number.isNaN(ts)) return false;
  return now - ts <= CARE_WINDOW_MS;
}

/**
 * Fail-closed gates before outbound inbox dispatch.
 * Free-form text/media requires an open 24h customer care window unless an approved template is used.
 * Demo accounts (`forceDemo`) may still compose free-form outside the window for agent UX;
 * live mode requires an approved template when outside the window.
 */
export async function assertInboxOutboundAllowed(input: {
  accountId: string;
  conversationId: string;
  waId: string;
  leadId?: string | null;
  usesApprovedTemplate?: boolean;
  forceDemo?: boolean;
}): Promise<InboxSendGate> {
  await ensureSeeded();

  if (await isWaOptedOut(input.accountId, input.waId)) {
    return { ok: false, error: "Recipient opted out of WhatsApp.", code: "opted_out" };
  }

  if (input.leadId) {
    const lead = await sqlOne<{
      consent: boolean;
      whatsapp_consent: boolean | null;
      status: string | null;
    }>(
      `select consent, whatsapp_consent, status from leads where account_id=$1 and id=$2`,
      [input.accountId, input.leadId],
    );
    if (lead && !leadHasWhatsAppConsent(lead)) {
      return {
        ok: false,
        error: "Lead has not consented to WhatsApp messages.",
        code: "no_consent",
      };
    }
  }

  const lastInboundAt = await getLastInboundAt(input.accountId, input.conversationId);
  const withinCareWindow = isWithinCareWindow(lastInboundAt);

  if (withinCareWindow || input.usesApprovedTemplate) {
    return { ok: true, withinCareWindow, lastInboundAt };
  }

  if (input.forceDemo) {
    return { ok: true, withinCareWindow: false, lastInboundAt };
  }

  return {
    ok: false,
    error:
      "Outside the 24-hour customer care window. Use an approved WhatsApp template or wait for a customer reply.",
    code: "outside_care_window",
    lastInboundAt,
  };
}

export async function getApprovedWaTemplate(
  accountId: string,
  templateName: string,
  language?: string,
) {
  await ensureSeeded();
  if (language?.trim()) {
    return sqlOne<{
      id: string;
      name: string;
      language: string;
      status: string;
      body_preview: string | null;
      variables: unknown;
      components: unknown;
    }>(
      `select id, name, language, status, body_preview, variables, components
       from wa_message_templates
       where account_id=$1 and lower(name)=lower($2) and lower(language)=lower($3)
         and status in ('approved','demo')
       limit 1`,
      [accountId, templateName, language.trim()],
    );
  }
  return sqlOne<{
    id: string;
    name: string;
    language: string;
    status: string;
    body_preview: string | null;
    variables: unknown;
    components: unknown;
  }>(
    `select id, name, language, status, body_preview, variables, components
     from wa_message_templates
     where account_id=$1 and lower(name)=lower($2)
       and status in ('approved','demo')
     order by case when status='approved' then 0 else 1 end, updated_at desc
     limit 1`,
    [accountId, templateName],
  );
}
