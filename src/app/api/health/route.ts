import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { jobQueueStats } from "@/lib/jobs/recovery";
import { logError } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

/**
 * Liveness / readiness probe.
 * GET /api/health — DB connectivity + optional queue/worker snapshot.
 * Never exposes secrets, connection strings, or stack traces.
 * Redis is not used by this application (Postgres SKIP LOCKED queues).
 */
export async function GET(request: Request) {
  const started = Date.now();
  const url = new URL(request.url);
  const deep = url.searchParams.get("deep") === "1";

  try {
    await ensureSeeded();
    const row = await sqlOne<{ ok: number }>(`select 1::int as ok`);
    if (!row || row.ok !== 1) {
      return NextResponse.json(
        { status: "degraded", db: "unexpected", latency_ms: Date.now() - started },
        { status: 503 },
      );
    }

    const body: Record<string, unknown> = {
      status: "ok",
      db: "ok",
      redis: "not_used",
      latency_ms: Date.now() - started,
      time: new Date().toISOString(),
    };

    if (deep) {
      try {
        body.queues = await jobQueueStats();
      } catch (err) {
        logError("health.queue_stats_failed", {
          error: err instanceof Error ? err.message : "unknown",
        });
        body.queues = { error: "unavailable" };
      }

      try {
        const leases = await sql<{
          lease_name: string;
          active: boolean;
          updated_at: string | null;
        }>(
          `select lease_name,
                  (expires_at > now()) as active,
                  updated_at::text
           from worker_leases
           order by lease_name
           limit 20`,
        );
        body.workers = {
          leases: leases.map((l) => ({
            name: l.lease_name,
            active: Boolean(l.active),
            updated_at: l.updated_at,
          })),
        };
      } catch {
        body.workers = { leases: [], note: "schema_unavailable" };
      }
    }

    return NextResponse.json(body);
  } catch (err) {
    logError("health.db_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      {
        status: "unhealthy",
        db: "error",
        redis: "not_used",
        latency_ms: Date.now() - started,
      },
      { status: 503 },
    );
  }
}
