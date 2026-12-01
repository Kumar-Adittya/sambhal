import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { jobQueueStats } from "@/lib/jobs/recovery";
import { logError } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

/**
 * Liveness / readiness probe.
 * GET /api/health — DB connectivity + optional queue snapshot.
 * Never exposes secrets or stack traces.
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
        latency_ms: Date.now() - started,
      },
      { status: 503 },
    );
  }
}
