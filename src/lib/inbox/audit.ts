import { ensureSeeded, sql } from "@/lib/db";

export async function recordConversationAudit(input: {
  accountId: string;
  conversationId: string;
  actorUserId?: string | null;
  eventType: string;
  fromValue?: string | null;
  toValue?: string | null;
  detail?: Record<string, unknown>;
}) {
  await ensureSeeded();
  await sql(
    `insert into conversation_audit_events
       (account_id, conversation_id, actor_user_id, event_type, from_value, to_value, detail)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      input.accountId,
      input.conversationId,
      input.actorUserId ?? null,
      input.eventType,
      input.fromValue ?? null,
      input.toValue ?? null,
      JSON.stringify(input.detail || {}),
    ],
  );
}
