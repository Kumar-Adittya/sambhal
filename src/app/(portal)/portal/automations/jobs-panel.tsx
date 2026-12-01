"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

type Job = {
  id: string;
  trigger_key: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  rule_name?: string | null;
  demo?: boolean;
};

export function AutomationJobsPanel({ jobs }: { jobs: Job[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run(action: string, jobId?: string) {
    setPending(true);
    try {
      await fetch("/api/automations/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, job_id: jobId, limit: 20 }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => run("process")}>
          Process queue
        </Button>
      </div>
      {jobs.length === 0 ? (
        <p className="text-sm text-[var(--muted-foreground)]">No automation jobs yet.</p>
      ) : (
        <div className="space-y-2">
          {jobs.map((j) => (
            <div
              key={j.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium">
                  {j.rule_name || j.trigger_key} · {j.status}
                  {j.demo ? " · demo" : ""}
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {formatDateTime(j.created_at)} · attempts {j.attempts}
                  {j.last_error ? ` · ${j.last_error}` : ""}
                </p>
              </div>
              {["failed", "skipped", "cancelled"].includes(j.status) && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => run("retry", j.id)}
                >
                  Retry
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
