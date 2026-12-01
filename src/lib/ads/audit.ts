import { ensureSeeded, sql } from "@/lib/db";

export async function writeMetaAudit(input: {
  accountId: string;
  actorUserId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  detail?: Record<string, unknown>;
}) {
  await ensureSeeded();
  await sql(
    `insert into meta_integration_audit_logs
       (account_id, actor_user_id, action, entity_type, entity_id, detail)
     values ($1::uuid, nullif($2,'')::uuid, $3, $4, $5, $6::jsonb)`,
    [
      input.accountId,
      input.actorUserId || "",
      input.action,
      input.entityType || null,
      input.entityId || null,
      JSON.stringify(input.detail || {}),
    ],
  );
}
