import { ensureSeeded, sql } from "@/lib/db";

export type AuditEntityType =
  | "subscription_request"
  | "manual_payment"
  | "subscription"
  | "feature_override"
  | "plan"
  | "account";

export async function recordSubscriptionAudit(input: {
  accountId: string;
  actorUserId?: string | null;
  action: string;
  entityType: AuditEntityType;
  entityId?: string | null;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
}) {
  await ensureSeeded();
  await sql(
    `insert into subscription_audit_logs
       (account_id, actor_user_id, action, entity_type, entity_id, previous_value, new_value, reason)
     values ($1::uuid,$2::uuid,$3,$4,$5::uuid,$6::jsonb,$7::jsonb,$8)`,
    [
      input.accountId,
      input.actorUserId || null,
      input.action,
      input.entityType,
      input.entityId || null,
      JSON.stringify(input.previousValue || {}),
      JSON.stringify(input.newValue || {}),
      input.reason || null,
    ],
  );
}

export async function listSubscriptionAudit(accountId: string, limit = 100) {
  await ensureSeeded();
  return sql(
    `select id, account_id, actor_user_id, action, entity_type, entity_id,
            previous_value, new_value, reason, created_at
     from subscription_audit_logs
     where account_id=$1
     order by created_at desc
     limit $2`,
    [accountId, limit],
  );
}
