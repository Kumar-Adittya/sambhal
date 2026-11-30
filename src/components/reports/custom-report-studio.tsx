"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { ReportDefinition, ReportType } from "@/lib/reports";

type ReportPayload = {
  type: ReportType;
  title: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | boolean | null>[];
  summary?: Record<string, string | number>;
};

const CATEGORY_LABEL: Record<string, string> = {
  overview: "Overview",
  crm: "CRM & inventory",
  operations: "Operations",
  marketing: "Marketing",
  digital: "Digital assets",
};

export function CustomReportStudio({ catalog }: { catalog: ReportDefinition[] }) {
  const [type, setType] = useState<ReportType>("leads");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ReportPayload | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, ReportDefinition[]>();
    for (const item of catalog) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const selected = catalog.find((c) => c.id === type);

  async function runReport() {
    setPending(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ type, view: "table" });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await fetch(`/api/reports?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not run report");
        return;
      }
      setReport(data.report as ReportPayload);
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  function exportUrl(format: "csv" | "xlsx") {
    const qs = new URLSearchParams({ type, format });
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    return `/api/reports/export?${qs.toString()}`;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-1">
          <Label>Report type</Label>
          <div className="max-h-[28rem] space-y-4 overflow-auto rounded-md border border-[var(--border)] p-3">
            {grouped.map(([category, items]) => (
              <div key={category} className="space-y-2">
                <p className="text-xs font-medium text-[var(--muted-foreground)]">
                  {CATEGORY_LABEL[category] || category}
                </p>
                <div className="space-y-1">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setType(item.id);
                        setReport(null);
                        setError(null);
                      }}
                      className={`w-full rounded-md border px-3 py-2 text-left text-sm transition ${
                        type === item.id
                          ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                          : "border-transparent hover:bg-[var(--muted)]"
                      }`}
                    >
                      <span className="block font-medium">{item.label}</span>
                      <span className="block text-xs text-[var(--muted-foreground)]">{item.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{selected?.label}</p>
                <p className="text-sm text-[var(--muted-foreground)]">{selected?.description}</p>
              </div>
              <Badge>{CATEGORY_LABEL[selected?.category || ""] || selected?.category}</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="from">From date</Label>
                <Input
                  id="from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="to">To date</Label>
                <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--muted-foreground)]">
              Leave dates empty for all-time. Date filters apply where the module has timestamps
              (leads, visits, campaigns, events, etc.).
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={runReport} disabled={pending}>
                {pending ? "Running…" : "Run report"}
              </Button>
              <Button asChild type="button" variant="outline" disabled={!report}>
                <a href={exportUrl("csv")}>Extract CSV</a>
              </Button>
              <Button asChild type="button" variant="outline" disabled={!report}>
                <a href={exportUrl("xlsx")}>Extract Excel</a>
              </Button>
            </div>
            {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          </div>

          {report && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {report.title} · {report.rows.length} rows
                </p>
                {report.summary && (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {Object.entries(report.summary)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
              {report.rows.length === 0 ? (
                <p className="rounded-md border border-[var(--border)] p-6 text-center text-sm text-[var(--muted-foreground)]">
                  No rows for this selection. Try widening the date range.
                </p>
              ) : (
                <div className="table-wrap max-h-[32rem] overflow-auto rounded-md border border-[var(--border)]">
                  <table className="data-table">
                    <thead className="sticky top-0 bg-[var(--muted)]">
                      <tr>
                        {report.columns.map((c) => (
                          <th key={c.key}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.slice(0, 500).map((row, idx) => (
                        <tr key={idx}>
                          {report.columns.map((c) => (
                            <td key={c.key}>
                              {row[c.key] == null || row[c.key] === ""
                                ? "—"
                                : String(row[c.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {report.rows.length > 500 && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Showing first 500 rows in preview — extract CSV/Excel for the full set.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
