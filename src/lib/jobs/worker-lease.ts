/**
 * Postgres lease lock for cron/dispatch workers — prevents overlapping runs.
 */
import { randomBytes } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export async function ensureWorkerLeasesSchema() {
  await sql(`
    create table if not exists worker_leases (
      lease_name text primary key,
      holder_id text not null,
      expires_at timestamptz not null,
      updated_at timestamptz not null default now(),
      last_result jsonb not null default '{}'::jsonb
    )
  `);
}

export async function acquireWorkerLease(input: {
  leaseName: string;
  ttlSeconds?: number;
  holderId?: string;
}): Promise<{ ok: true; holderId: string } | { ok: false; reason: "held" }> {
  await ensureSeeded();
  await ensureWorkerLeasesSchema();
  const ttl = Math.min(Math.max(input.ttlSeconds ?? 120, 15), 900);
  const holderId = input.holderId || `worker_${randomBytes(8).toString("hex")}`;
  const row = await sqlOne<{ lease_name: string }>(
    `insert into worker_leases (lease_name, holder_id, expires_at, updated_at)
     values ($1, $2, now() + ($3::text || ' seconds')::interval, now())
     on conflict (lease_name) do update set
       holder_id = excluded.holder_id,
       expires_at = excluded.expires_at,
       updated_at = now()
     where worker_leases.expires_at < now()
        or worker_leases.holder_id = excluded.holder_id
     returning lease_name`,
    [input.leaseName, holderId, String(ttl)],
  );
  if (!row) return { ok: false, reason: "held" };
  return { ok: true, holderId };
}

export async function releaseWorkerLease(input: {
  leaseName: string;
  holderId: string;
  result?: Record<string, unknown>;
}) {
  await ensureSeeded();
  await ensureWorkerLeasesSchema();
  await sql(
    `update worker_leases set
       expires_at = now() - interval '1 second',
       last_result = coalesce($3::jsonb, last_result),
       updated_at = now()
     where lease_name = $1 and holder_id = $2`,
    [input.leaseName, input.holderId, JSON.stringify(input.result || {})],
  );
}
