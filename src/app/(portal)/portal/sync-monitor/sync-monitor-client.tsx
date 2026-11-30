"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type JobRow = {
  kind: "publish" | "webhook";
  id: string;
  portal_code: string;
  status: string;
  attempts: number;
  max_attempts: number;
  demo: boolean;
  last_error: string | null;
  created_at: string;
  external_listing_id: string | null;
  detail: string;
  processing_status: string | null;
};

export function SyncMonitorClient({ rows }: { rows: JobRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function retry(row: JobRow) {
    setError(null);
    start(async () => {
      const res = await fetch("/api/portal/sync-monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry", kind: row.kind, job_id: row.id }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error || "Retry failed");
        return;
      }
      router.refresh();
    });
  }

  async function viewError(row: JobRow) {
    setError(null);
    const res = await fetch(
      `/api/portal/sync-monitor?kind=${row.kind}&job_id=${encodeURIComponent(row.id)}`,
    );
    const body = (await res.json()) as { detail?: Record<string, unknown>; error?: string };
    if (!res.ok) {
      setError(body.error || "Could not load details");
      return;
    }
    setDetail(body.detail || null);
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Card className="overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kind</th>
                <th>Portal</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>External ID</th>
                <th>Detail</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No sync jobs match these filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={`${row.kind}-${row.id}`}>
                    <td className="capitalize">{row.kind}</td>
                    <td>{row.portal_code}</td>
                    <td>
                      <Badge
                        tone={
                          row.status === "failed"
                            ? "danger"
                            : row.status === "completed"
                              ? "success"
                              : "outline"
                        }
                      >
                        {row.status}
                      </Badge>
                      {row.demo ? (
                        <Badge tone="warning" className="ml-1">
                          DEMO
                        </Badge>
                      ) : null}
                      {row.processing_status ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          webhook · {row.processing_status}
                        </p>
                      ) : null}
                    </td>
                    <td className="tabular">
                      {row.attempts}/{row.max_attempts}
                    </td>
                    <td className="max-w-[140px] truncate text-muted-foreground">
                      {row.external_listing_id || "—"}
                    </td>
                    <td className="max-w-[200px]">
                      <p className="truncate text-sm">{row.detail}</p>
                      {row.last_error ? (
                        <p className="truncate text-xs text-destructive" title={row.last_error}>
                          {row.last_error}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-muted-foreground">
                      {new Date(row.created_at).toLocaleString("en-IN")}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending || (row.status !== "failed" && row.kind === "publish")}
                          onClick={() => retry(row)}
                        >
                          Retry
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => viewError(row)}
                        >
                          Details
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {detail ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Raw job details</CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent>
            <pre className="max-h-80 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-xs">
              {JSON.stringify(detail, null, 2)}
            </pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
