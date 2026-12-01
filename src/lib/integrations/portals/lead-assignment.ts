import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export type AssignmentStrategy =
  | "round_robin"
  | "manual"
  | "location"
  | "property_owner";

export type AssignmentRule = {
  account_id: string;
  strategy: AssignmentStrategy;
  default_user_id: string | null;
  enabled: boolean;
  config: Record<string, unknown>;
};

export async function ensureAssignmentRule(accountId: string): Promise<AssignmentRule> {
  await ensureSeeded();
  const existing = await sqlOne<AssignmentRule>(
    `select account_id, strategy, default_user_id, enabled, config
     from lead_assignment_rules where account_id=$1`,
    [accountId],
  );
  if (existing) {
    return {
      ...existing,
      config: (existing.config as Record<string, unknown>) || {},
    };
  }

  const owner = await sqlOne<{ id: string }>(
    `select id from portal_users
     where account_id=$1 and role='dealer_admin' and active=true
     order by created_at asc limit 1`,
    [accountId],
  );

  await sql(
    `insert into lead_assignment_rules (account_id, strategy, default_user_id, enabled, config)
     values ($1,'property_owner',$2,true,'{}'::jsonb)
     on conflict (account_id) do nothing`,
    [accountId, owner?.id ?? null],
  );

  return {
    account_id: accountId,
    strategy: "property_owner",
    default_user_id: owner?.id ?? null,
    enabled: true,
    config: {},
  };
}

export async function updateAssignmentRule(input: {
  accountId: string;
  strategy: AssignmentStrategy;
  defaultUserId?: string | null;
  enabled?: boolean;
  config?: Record<string, unknown>;
}) {
  await ensureAssignmentRule(input.accountId);
  await sql(
    `update lead_assignment_rules set
       strategy=$2,
       default_user_id=coalesce($3, default_user_id),
       enabled=coalesce($4, enabled),
       config=coalesce($5::jsonb, config),
       updated_at=now()
     where account_id=$1`,
    [
      input.accountId,
      input.strategy,
      input.defaultUserId ?? null,
      input.enabled ?? null,
      input.config ? JSON.stringify(input.config) : null,
    ],
  );
  return ensureAssignmentRule(input.accountId);
}

async function listAssignableUsers(accountId: string) {
  return sql<{ id: string; name: string; email: string }>(
    `select id, name, email from portal_users
     where account_id=$1 and active=true and role='dealer_admin'
     order by created_at asc`,
    [accountId],
  );
}

/**
 * Resolve assignee for a new lead. Never crosses tenants.
 */
export async function assignLeadOwner(input: {
  accountId: string;
  preferredLocation?: string | null;
  listingId?: string | null;
  manualUserId?: string | null;
}): Promise<{ userId: string | null; strategy: AssignmentStrategy; reason: string }> {
  const rule = await ensureAssignmentRule(input.accountId);
  if (!rule.enabled) {
    return { userId: null, strategy: rule.strategy, reason: "assignment_disabled" };
  }

  const agents = await listAssignableUsers(input.accountId);

  if (input.manualUserId) {
    const ok = agents.some((a) => a.id === input.manualUserId);
    if (ok) {
      return {
        userId: input.manualUserId,
        strategy: "manual",
        reason: "manual_override",
      };
    }
  }

  if (rule.strategy === "manual") {
    return {
      userId: rule.default_user_id,
      strategy: "manual",
      reason: "manual_default",
    };
  }

  if (rule.strategy === "property_owner" || rule.strategy === "location") {
    // Single-tenant dealer_admin is the property owner / location desk for this account.
    const owner =
      rule.default_user_id && agents.some((a) => a.id === rule.default_user_id)
        ? rule.default_user_id
        : agents[0]?.id ?? null;
    return {
      userId: owner,
      strategy: rule.strategy,
      reason:
        rule.strategy === "location"
          ? `location:${input.preferredLocation || "unspecified"}`
          : `property:${input.listingId || "unlinked"}`,
    };
  }

  // round_robin
  if (agents.length === 0) {
    return { userId: null, strategy: "round_robin", reason: "no_agents" };
  }
  const lastId = typeof rule.config.last_user_id === "string" ? rule.config.last_user_id : null;
  const idx = lastId ? agents.findIndex((a) => a.id === lastId) : -1;
  const next = agents[(idx + 1) % agents.length];
  await sql(
    `update lead_assignment_rules
     set config=$2::jsonb, updated_at=now()
     where account_id=$1`,
    [input.accountId, JSON.stringify({ ...rule.config, last_user_id: next.id })],
  );
  return { userId: next.id, strategy: "round_robin", reason: "round_robin" };
}
