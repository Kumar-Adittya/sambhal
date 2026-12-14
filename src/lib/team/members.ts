import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { ensureTeamAndBotHoursSchema } from "@/lib/team/schema";
import { validateNewPassword } from "@/lib/auth/password-reset";
import type { AgentAvailability } from "@/lib/whatsapp/agent-routing";

export type TeamMember = {
  id: string;
  email: string;
  name: string;
  role: "dealer_admin" | "agent";
  active: boolean;
  is_routing_agent: boolean;
  agent_availability: AgentAvailability;
  routing_weight: number;
  max_active_conversations: number;
  created_at: string;
};

export async function listTeamMembers(accountId: string): Promise<TeamMember[]> {
  await ensureSeeded();
  await ensureTeamAndBotHoursSchema();
  return sql<TeamMember>(
    `select id, email, name, role, active,
            coalesce(is_routing_agent,true) as is_routing_agent,
            coalesce(agent_availability,'available') as agent_availability,
            coalesce(routing_weight,1) as routing_weight,
            coalesce(max_active_conversations,20) as max_active_conversations,
            created_at::text as created_at
     from portal_users
     where account_id=$1 and role in ('dealer_admin','agent')
     order by case when role='dealer_admin' then 0 else 1 end, name asc`,
    [accountId],
  );
}

export async function createTeamMember(input: {
  accountId: string;
  name: string;
  email: string;
  password: string;
  /** Agent handles inbox; Owner is a full dealer_admin. */
  role?: "agent" | "dealer_admin";
  isRoutingAgent?: boolean;
}) {
  await ensureSeeded();
  await ensureTeamAndBotHoursSchema();

  const role = input.role === "dealer_admin" ? "dealer_admin" : "agent";
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const passwordError = validateNewPassword(input.password);
  if (!name) return { ok: false as const, error: "Name is required" };
  if (!email || !email.includes("@")) return { ok: false as const, error: "Valid email required" };
  if (passwordError) return { ok: false as const, error: passwordError };

  const existing = await sqlOne(`select id from portal_users where lower(email)=$1`, [email]);
  if (existing) return { ok: false as const, error: "Email is already in use" };

  // Owners are not WhatsApp routing agents by default; agents opt in via the checkbox.
  const routing = role === "agent" ? input.isRoutingAgent !== false : false;

  const row = await sqlOne<TeamMember>(
    `insert into portal_users
       (email, name, password_hash, role, account_id, active,
        agent_availability, routing_weight, is_routing_agent, max_active_conversations)
     values ($1,$2,$3,$4,$5,true,'available',1,$6,20)
     returning id, email, name, role, active,
       coalesce(is_routing_agent,true) as is_routing_agent,
       coalesce(agent_availability,'available') as agent_availability,
       coalesce(routing_weight,1) as routing_weight,
       coalesce(max_active_conversations,20) as max_active_conversations,
       created_at::text as created_at`,
    [email, name, hashPassword(input.password), role, input.accountId, routing],
  );
  if (!row) return { ok: false as const, error: "Could not create user" };
  return { ok: true as const, member: row };
}

/** @deprecated Prefer createTeamMember */
export async function createAgentMember(input: {
  accountId: string;
  name: string;
  email: string;
  password: string;
  isRoutingAgent?: boolean;
}) {
  return createTeamMember({ ...input, role: "agent" });
}

export async function updateTeamMember(input: {
  accountId: string;
  userId: string;
  actorUserId: string;
  name?: string;
  active?: boolean;
  isRoutingAgent?: boolean;
  availability?: AgentAvailability;
  password?: string;
}) {
  await ensureSeeded();
  await ensureTeamAndBotHoursSchema();

  const member = await sqlOne<{ id: string; role: string }>(
    `select id, role from portal_users where account_id=$1 and id=$2`,
    [input.accountId, input.userId],
  );
  if (!member) return { ok: false as const, error: "Member not found" };
  // Never lock yourself out.
  if (member.role === "dealer_admin" && input.active === false && input.userId === input.actorUserId) {
    return { ok: false as const, error: "You cannot deactivate your own owner account" };
  }
  // Keep at least one active owner on the account.
  if (member.role === "dealer_admin" && input.active === false) {
    const others = await sqlOne<{ n: number }>(
      `select count(*)::int as n from portal_users
       where account_id=$1 and role='dealer_admin' and active=true and id<>$2`,
      [input.accountId, input.userId],
    );
    if (!others?.n) {
      return { ok: false as const, error: "Keep at least one active owner on this account" };
    }
  }

  if (input.password) {
    const passwordError = validateNewPassword(input.password);
    if (passwordError) return { ok: false as const, error: passwordError };
  }

  const allowed: AgentAvailability[] = [
    "available",
    "busy",
    "lunch_break",
    "on_leave",
    "checked_out",
  ];
  if (input.availability && !allowed.includes(input.availability)) {
    return { ok: false as const, error: "Invalid availability" };
  }

  const row = await sqlOne<TeamMember>(
    `update portal_users set
       name = coalesce($3, name),
       active = coalesce($4, active),
       is_routing_agent = coalesce($5, is_routing_agent),
       agent_availability = coalesce($6, agent_availability),
       password_hash = coalesce($7, password_hash),
       password_updated_at = case when $7 is not null then now() else password_updated_at end,
       updated_at = now()
     where account_id=$1 and id=$2
     returning id, email, name, role, active,
       coalesce(is_routing_agent,true) as is_routing_agent,
       coalesce(agent_availability,'available') as agent_availability,
       coalesce(routing_weight,1) as routing_weight,
       coalesce(max_active_conversations,20) as max_active_conversations,
       created_at::text as created_at`,
    [
      input.accountId,
      input.userId,
      input.name?.trim() || null,
      typeof input.active === "boolean" ? input.active : null,
      typeof input.isRoutingAgent === "boolean" ? input.isRoutingAgent : null,
      input.availability || null,
      input.password ? hashPassword(input.password) : null,
    ],
  );
  if (!row) return { ok: false as const, error: "Update failed" };
  return { ok: true as const, member: row };
}
