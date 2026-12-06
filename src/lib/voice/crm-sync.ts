import { ensureSeeded, sql } from "@/lib/db";
import type { VoiceCallStatus, VoiceDisposition } from "@/lib/voice/types";

export async function syncCallActivityToCrm(input: {
  accountId: string;
  callId: string;
  leadId?: string | null;
  agentUserId?: string | null;
  status: VoiceCallStatus;
  disposition?: VoiceDisposition | null;
  notes?: string | null;
}) {
  if (!input.leadId) return;
  await ensureSeeded();

  const detail = {
    call_id: input.callId,
    status: input.status,
    disposition: input.disposition || null,
    notes: input.notes || null,
    agent_user_id: input.agentUserId || null,
  };

  await sql(
    `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
     values ($1,$2,'voice_call',$3,$4::jsonb)`,
    [
      input.accountId,
      input.leadId,
      input.disposition
        ? `Call ${input.status.toLowerCase()} — ${input.disposition}`
        : `Call ${input.status.toLowerCase()}`,
      JSON.stringify(detail),
    ],
  );

  if (input.disposition === "interested") {
    await sql(
      `update leads set status = case when status in ('new','contacted') then 'qualified' else status end,
         updated_at = now()
       where account_id = $1 and id = $2`,
      [input.accountId, input.leadId],
    ).catch(() => undefined);
  }
  if (input.disposition === "converted") {
    await sql(
      `update leads set status = 'converted', updated_at = now() where account_id = $1 and id = $2`,
      [input.accountId, input.leadId],
    ).catch(() => undefined);
  }
  if (input.disposition === "not_interested") {
    await sql(
      `update leads set status = 'not_interested', updated_at = now() where account_id = $1 and id = $2`,
      [input.accountId, input.leadId],
    ).catch(() => undefined);
  }
  if (input.disposition === "wrong_number") {
    await sql(
      `insert into suppression_list (account_id, channel, address, reason)
       select $1, 'call', r.phone_normalized, 'wrong_number'
       from voice_calls c
       join voice_campaign_recipients r on r.id = c.recipient_id
       where c.id = $2
       on conflict (account_id, channel, address) do nothing`,
      [input.accountId, input.callId],
    ).catch(() => undefined);
  }
}
