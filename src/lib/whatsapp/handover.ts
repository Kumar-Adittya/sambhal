import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export type ControlMode = "BOT_ACTIVE" | "HUMAN_TAKEOVER";

export async function takeOverConversation(input: {
  accountId: string;
  conversationId: string;
  agentUserId: string;
  reason?: string;
  pauseMinutes?: number;
}) {
  await ensureSeeded();
  const conv = await sqlOne<{ control_mode: string | null; status: string }>(
    `select control_mode, status from conversations where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId],
  );
  if (!conv) throw new Error("not_found");

  const fromMode: ControlMode =
    conv.control_mode === "HUMAN_TAKEOVER" || conv.status === "human"
      ? "HUMAN_TAKEOVER"
      : "BOT_ACTIVE";

  const minutes = Number(input.pauseMinutes || 60);
  await sql(
    `update conversations set
       control_mode='HUMAN_TAKEOVER',
       status='human',
       inbox_status='assigned',
       assigned_to_user_id=coalesce(assigned_to_user_id, $3::uuid),
       takeover_reason=$4,
       takeover_at=now(),
       release_at=null,
       human_takeover_until = now() + ($5::int || ' minutes')::interval
     where account_id=$1 and id=$2`,
    [
      input.accountId,
      input.conversationId,
      input.agentUserId,
      input.reason || "agent_takeover",
      minutes,
    ],
  );

  await sql(
    `insert into conversation_handovers
       (account_id, conversation_id, from_mode, to_mode, agent_user_id, reason)
     values ($1,$2,$3,'HUMAN_TAKEOVER',$4,$5)`,
    [input.accountId, input.conversationId, fromMode, input.agentUserId, input.reason || "agent_takeover"],
  );

  await sql(
    `insert into conversation_messages
       (conversation_id, account_id, direction, body, is_automated, delivery_status)
     values ($1,$2,'note',$3,true,'pending')`,
    [
      input.conversationId,
      input.accountId,
      `Human takeover — bot paused. Reason: ${input.reason || "agent_takeover"}`,
    ],
  );

  return { control_mode: "HUMAN_TAKEOVER" as const };
}

export async function releaseToBot(input: {
  accountId: string;
  conversationId: string;
  agentUserId?: string | null;
  reason?: string;
}) {
  await ensureSeeded();
  const conv = await sqlOne<{ control_mode: string | null; status: string }>(
    `select control_mode, status from conversations where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId],
  );
  if (!conv) throw new Error("not_found");

  const fromMode: ControlMode =
    conv.control_mode === "HUMAN_TAKEOVER" || conv.status === "human"
      ? "HUMAN_TAKEOVER"
      : "BOT_ACTIVE";

  await sql(
    `update conversations set
       control_mode='BOT_ACTIVE',
       status='bot',
       inbox_status='open',
       human_takeover_until=null,
       release_at=now(),
       takeover_reason=null
     where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId],
  );

  await sql(
    `insert into conversation_handovers
       (account_id, conversation_id, from_mode, to_mode, agent_user_id, reason)
     values ($1,$2,$3,'BOT_ACTIVE',$4,$5)`,
    [
      input.accountId,
      input.conversationId,
      fromMode,
      input.agentUserId ?? null,
      input.reason || "release_to_bot",
    ],
  );

  await sql(
    `insert into conversation_messages
       (conversation_id, account_id, direction, body, is_automated, delivery_status)
     values ($1,$2,'note',$3,true,'pending')`,
    [
      input.conversationId,
      input.accountId,
      `Released to bot — automated replies resumed.`,
    ],
  );

  return { control_mode: "BOT_ACTIVE" as const };
}

export async function listHandovers(accountId: string, conversationId: string) {
  await ensureSeeded();
  return sql(
    `select id, from_mode, to_mode, agent_user_id, reason, created_at
     from conversation_handovers
     where account_id=$1 and conversation_id=$2
     order by created_at asc`,
    [accountId, conversationId],
  );
}
