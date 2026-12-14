import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureTeamAndBotHoursSchema } from "@/lib/team/schema";
import { isWithinCallingHours } from "@/lib/voice/compliance";

export type AgentAvailability =
  | "available"
  | "busy"
  | "lunch_break"
  | "on_leave"
  | "checked_out";

export type RoutingStrategy = "round_robin" | "workload" | "weighted" | "manual";

export type WorkingHours = {
  start?: string;
  end?: string;
  days?: number[];
};

export type RoutingConfig = {
  strategy: RoutingStrategy;
  fallback_message: string | null;
  notify_admin_on_queue: boolean;
  timezone: string;
  working_hours_enabled: boolean;
  working_hours: WorkingHours;
  outside_hours_message: string | null;
};

export type RoutingAgent = {
  id: string;
  name: string;
  agent_availability: AgentAvailability;
  routing_weight: number;
  max_active_conversations: number;
  active_count: number;
};

const DEFAULT_OUTSIDE_HOURS =
  "Thanks for messaging us. Our team is currently offline. We will reply during working hours.";

export async function ensureRoutingConfig(accountId: string) {
  await ensureSeeded();
  await ensureTeamAndBotHoursSchema();
  await sql(
    `insert into agent_routing_config (account_id) values ($1)
     on conflict (account_id) do nothing`,
    [accountId],
  );
  const row = await sqlOne<{
    strategy: RoutingStrategy;
    fallback_message: string | null;
    notify_admin_on_queue: boolean;
    timezone: string | null;
    working_hours_enabled: boolean | null;
    working_hours: WorkingHours | string | null;
    outside_hours_message: string | null;
  }>(
    `select strategy, fallback_message, notify_admin_on_queue,
            timezone, working_hours_enabled, working_hours, outside_hours_message
     from agent_routing_config where account_id=$1`,
    [accountId],
  );
  if (!row) return null;
  const hours =
    typeof row.working_hours === "string"
      ? (JSON.parse(row.working_hours) as WorkingHours)
      : row.working_hours || { start: "09:00", end: "19:00", days: [1, 2, 3, 4, 5, 6] };
  return {
    strategy: row.strategy,
    fallback_message: row.fallback_message,
    notify_admin_on_queue: row.notify_admin_on_queue,
    timezone: row.timezone || "Asia/Kolkata",
    working_hours_enabled: Boolean(row.working_hours_enabled),
    working_hours: hours,
    outside_hours_message: row.outside_hours_message,
  } satisfies RoutingConfig;
}

/** When working hours are enabled and now is outside the window, return the fallback text. */
export async function getOutsideHoursReply(accountId: string, now = new Date()) {
  const config = await ensureRoutingConfig(accountId);
  if (!config?.working_hours_enabled) return null;
  const inside = isWithinCallingHours({
    now,
    timezone: config.timezone,
    hours: config.working_hours,
  });
  if (inside) return null;
  return (config.outside_hours_message || DEFAULT_OUTSIDE_HOURS).trim() || DEFAULT_OUTSIDE_HOURS;
}

export async function listEligibleAgents(accountId: string): Promise<RoutingAgent[]> {
  await ensureSeeded();
  return sql<RoutingAgent>(
    `select u.id, u.name,
            coalesce(u.agent_availability,'available') as agent_availability,
            coalesce(u.routing_weight,1) as routing_weight,
            coalesce(u.max_active_conversations,20) as max_active_conversations,
            (
              select count(*)::int from conversations c
              where c.account_id=u.account_id
                and c.assigned_to_user_id=u.id
                and coalesce(c.inbox_status,'open') not in ('resolved')
                and coalesce(c.status,'open') not in ('closed','resolved')
            ) as active_count
     from portal_users u
     where u.account_id=$1
       and u.active=true
       and coalesce(u.is_routing_agent,true)=true
       and coalesce(u.agent_availability,'available')='available'
     order by u.name asc`,
    [accountId],
  ).then((rows) =>
    rows.filter((a) => a.active_count < (a.max_active_conversations || 20)),
  );
}

export async function setAgentAvailability(
  accountId: string,
  userId: string,
  availability: AgentAvailability,
) {
  await ensureSeeded();
  return sqlOne(
    `update portal_users set agent_availability=$3
     where account_id=$1 and id=$2
     returning id, name, agent_availability, routing_weight`,
    [accountId, userId, availability],
  );
}

async function pickRoundRobin(accountId: string, agents: RoutingAgent[]) {
  if (!agents.length) return null;
  const last = await sqlOne<{ agent_user_id: string | null }>(
    `select agent_user_id from agent_assignment_events
     where account_id=$1 and strategy='round_robin'
     order by created_at desc limit 1`,
    [accountId],
  );
  if (!last?.agent_user_id) return agents[0];
  const idx = agents.findIndex((a) => a.id === last.agent_user_id);
  return agents[(idx + 1) % agents.length];
}

function pickWorkload(agents: RoutingAgent[]) {
  return [...agents].sort((a, b) => a.active_count - b.active_count || a.name.localeCompare(b.name))[0] || null;
}

function pickWeighted(agents: RoutingAgent[]) {
  const total = agents.reduce((s, a) => s + Number(a.routing_weight || 1), 0);
  if (total <= 0) return agents[0] || null;
  let r = Math.random() * total;
  for (const a of agents) {
    r -= Number(a.routing_weight || 1);
    if (r <= 0) return a;
  }
  return agents[agents.length - 1] || null;
}

export async function assignConversation(input: {
  accountId: string;
  conversationId: string;
  leadId?: string | null;
  strategy?: RoutingStrategy;
  agentUserId?: string | null;
}) {
  await ensureSeeded();
  const config = await ensureRoutingConfig(input.accountId);
  const strategy = input.strategy || config?.strategy || "round_robin";

  let agent: RoutingAgent | null = null;

  if (strategy === "manual" && input.agentUserId) {
    const rows = await listEligibleAgents(input.accountId);
    agent = rows.find((a) => a.id === input.agentUserId) || null;
    if (!agent) {
      // allow manual assign even if busy
      const forced = await sqlOne<RoutingAgent>(
        `select id, name,
                coalesce(agent_availability,'available') as agent_availability,
                coalesce(routing_weight,1) as routing_weight,
                coalesce(max_active_conversations,20) as max_active_conversations,
                0 as active_count
         from portal_users where account_id=$1 and id=$2`,
        [input.accountId, input.agentUserId],
      );
      agent = forced;
    }
  } else {
    const agents = await listEligibleAgents(input.accountId);
    if (!agents.length) {
      await sql(
        `insert into agent_assignment_events
           (account_id, conversation_id, lead_id, agent_user_id, strategy, detail)
         values ($1,$2,$3,null,'queue',$4::jsonb)`,
        [
          input.accountId,
          input.conversationId,
          input.leadId ?? null,
          JSON.stringify({ reason: "no_eligible_agents" }),
        ],
      );
      return {
        assigned: false as const,
        queued: true as const,
        fallback_message:
          config?.fallback_message ||
          "Thank you for messaging us. All agents are currently busy — we will respond shortly.",
        notify_admin: config?.notify_admin_on_queue ?? true,
      };
    }

    if (strategy === "workload") agent = pickWorkload(agents);
    else if (strategy === "weighted") agent = pickWeighted(agents);
    else agent = await pickRoundRobin(input.accountId, agents);
  }

  if (!agent) {
    return { assigned: false as const, queued: true as const };
  }

  await sql(
    `update conversations set
       assigned_to_user_id=$3,
       inbox_status='assigned',
       status=case when control_mode='HUMAN_TAKEOVER' then 'human' else 'assigned' end
     where account_id=$1 and id=$2`,
    [input.accountId, input.conversationId, agent.id],
  );

  await sql(
    `insert into agent_assignment_events
       (account_id, conversation_id, lead_id, agent_user_id, strategy, detail)
     values ($1,$2,$3,$4,$5,$6::jsonb)`,
    [
      input.accountId,
      input.conversationId,
      input.leadId ?? null,
      agent.id,
      strategy,
      JSON.stringify({
        agent_name: agent.name,
        active_count: agent.active_count,
        weight: agent.routing_weight,
      }),
    ],
  );

  try {
    const { notifyChatAssigned } = await import("@/lib/notifications");
    await notifyChatAssigned({
      accountId: input.accountId,
      userId: agent.id,
      conversationId: input.conversationId,
      leadId: input.leadId ?? null,
      detail: `Assigned via ${strategy.replaceAll("_", " ")}.`,
    });
  } catch {
    /* notifications must never block routing */
  }

  return { assigned: true as const, agent, strategy };
}

export async function updateRoutingConfig(
  accountId: string,
  patch: {
    strategy?: RoutingStrategy;
    fallback_message?: string | null;
    notify_admin_on_queue?: boolean;
    timezone?: string;
    working_hours_enabled?: boolean;
    working_hours?: WorkingHours | null;
    outside_hours_message?: string | null;
  },
) {
  await ensureSeeded();
  await ensureRoutingConfig(accountId);
  return sqlOne(
    `update agent_routing_config set
       strategy=coalesce($2, strategy),
       fallback_message=coalesce($3, fallback_message),
       notify_admin_on_queue=coalesce($4, notify_admin_on_queue),
       timezone=coalesce($5, timezone),
       working_hours_enabled=coalesce($6, working_hours_enabled),
       working_hours=coalesce($7::jsonb, working_hours),
       outside_hours_message=coalesce($8, outside_hours_message),
       updated_at=now()
     where account_id=$1
     returning *`,
    [
      accountId,
      patch.strategy ?? null,
      patch.fallback_message ?? null,
      patch.notify_admin_on_queue ?? null,
      patch.timezone?.trim() || null,
      typeof patch.working_hours_enabled === "boolean" ? patch.working_hours_enabled : null,
      patch.working_hours ? JSON.stringify(patch.working_hours) : null,
      patch.outside_hours_message !== undefined
        ? patch.outside_hours_message
        : null,
    ],
  );
}
