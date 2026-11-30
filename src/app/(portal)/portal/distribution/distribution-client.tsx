"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime, formatInr } from "@/lib/utils";
import { publishDisplayStatus } from "@/lib/integrations/portals/types";
import { cn } from "@/lib/utils";

type ListingOption = {
  id: string;
  title: string;
  property_code: string;
  city: string;
  locality: string;
  price: number;
  active: boolean;
};

type PortalOption = {
  code: string;
  name: string;
  strategy: string;
  account: {
    status_label: string;
    mode: string;
    can_publish: boolean;
    connection_status?: string;
  };
};

type PortalListing = {
  id: string;
  listing_id: string;
  portal_code: string;
  external_listing_id: string | null;
  status: string;
  last_error: string | null;
  updated_at: string;
  title?: string;
  property_code?: string;
};

type SyncLog = {
  id: string;
  portal_code: string;
  listing_id: string | null;
  action: string;
  status: string;
  error_message: string | null;
  created_at: string;
};

type JobRow = {
  id: string;
  portal_code: string;
  listing_id: string;
  action: string;
  status: string;
  demo: boolean;
  attempts: number;
  last_error: string | null;
  created_at: string;
};

type HistoryMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  q: string;
  status: string;
  portal: string;
};

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function statusTone(status: string) {
  if (status === "published") return "success" as const;
  if (status === "failed" || status === "validation_failed" || status === "rejected")
    return "danger" as const;
  if (status === "demo_simulated") return "brand" as const;
  if (status === "delisted" || status === "expired") return "default" as const;
  return "warning" as const;
}

export function DistributionClient({
  listings,
  portals,
  portalListings,
  historyMeta,
  syncLogs,
  jobs,
}: {
  listings: ListingOption[];
  portals: PortalOption[];
  portalListings: PortalListing[];
  historyMeta: HistoryMeta;
  syncLogs: SyncLog[];
  jobs: JobRow[];
}) {
  const router = useRouter();
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [listingQuery, setListingQuery] = useState("");
  const [selected, setSelected] = useState<string[]>(portals.map((p) => p.code));
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const filteredListings = useMemo(() => {
    const q = listingQuery.trim().toLowerCase();
    if (!q) return listings;
    return listings.filter((l) =>
      [l.title, l.property_code, l.city, l.locality].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
    );
  }, [listings, listingQuery]);

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId],
  );

  function togglePortal(code: string) {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function call(
    action: "preview" | "publish" | "update" | "delist" | "retry" | "export",
  ) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/portal/distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          listing_id: listingId,
          portal_codes: selected,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      if (action === "preview") {
        setPreview(data);
        setMessage("Preview ready — review validation before submitting.");
      } else if (action === "export") {
        setPreview(null);
        const code = selectedListing?.property_code || "listing";
        downloadJson(`sambhal-portal-export-${code}.json`, {
          warning: "EXPORT ONLY — not a live portal publication",
          ...data,
        });
        setMessage(
          "Authorized export downloaded. This file is for partner upload workflows and is not marked Published.",
        );
        router.refresh();
      } else {
        setPreview(null);
        const labels = (data.results || [])
          .map(
            (r: {
              portal_name: string;
              status_label: string;
              demo?: boolean;
              status?: string;
            }) =>
              `${r.portal_name}: ${r.status_label}${
                r.demo || r.status === "demo_simulated" ? " (DEMO — not live)" : ""
              }`,
          )
          .join(" · ");
        setMessage(labels || "Updated");
        router.refresh();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const previewRows = Array.isArray((preview as { previews?: unknown })?.previews)
    ? ((preview as { previews: Array<Record<string, unknown>> }).previews)
    : [];

  function historyHref(patch: Record<string, string | null>) {
    const params = new URLSearchParams();
    const next = {
      q: historyMeta.q,
      status: historyMeta.status,
      portal: historyMeta.portal,
      page: String(historyMeta.page),
      ...patch,
    };
    for (const [k, v] of Object.entries(next)) {
      if (v && v !== "all" && v !== "1") params.set(k, v);
      else if (k === "q" && v) params.set(k, v);
      else if (k === "status" && v && v !== "all") params.set(k, v);
      else if (k === "portal" && v && v !== "all") params.set(k, v);
      else if (k === "page" && v && v !== "1") params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/portal/distribution?${qs}` : "/portal/distribution";
  }

  if (listings.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-sm text-muted-foreground">
          No inventory listings yet. Add a property under Properties before distributing to portals.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {message ? (
        <p className="rounded-md border border-border bg-muted px-3 py-2 text-sm">{message}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Publish property to portals</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="listing-search">Search inventory</Label>
              <Input
                id="listing-search"
                value={listingQuery}
                onChange={(e) => setListingQuery(e.target.value)}
                placeholder="Code, title, city, locality"
              />
              <Label htmlFor="listing">Property</Label>
              <select
                id="listing"
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
              >
                {filteredListings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.property_code} · {l.title}
                  </option>
                ))}
              </select>
              {selectedListing ? (
                <p className="text-xs text-muted-foreground">
                  {selectedListing.locality}, {selectedListing.city} ·{" "}
                  {formatInr(Number(selectedListing.price))}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label>Target portals</Label>
              <div className="flex flex-wrap gap-2">
                {portals.map((p) => {
                  const on = selected.includes(p.code);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => togglePortal(p.code)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-left text-xs transition",
                        on
                          ? "border-primary bg-brand-soft text-primary"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="mt-0.5 block opacity-70">
                        {p.account.status_label} · {p.strategy.replaceAll("_", " ")}
                        {p.account.mode === "demo" ? " · DEMO" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !listingId || selected.length === 0} onClick={() => call("preview")}>
              Preview & validate
            </Button>
            <Button
              variant="secondary"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("publish")}
            >
              Submit publishing request
            </Button>
            <Button
              variant="outline"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("update")}
            >
              Update published
            </Button>
            <Button
              variant="outline"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("retry")}
            >
              Retry failed
            </Button>
            <Button
              variant="outline"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("export")}
            >
              Export XML/CSV/manual payload
            </Button>
            <Button
              variant="danger"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("delist")}
            >
              Request delist
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            Jobs are queued in the database, then processed safely without an external queue.
            Published is set only after an authorized portal confirmation. DEMO mocks never become
            live Published.
          </p>
        </CardContent>
      </Card>

      {previewRows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Portal-specific preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {previewRows.map((row) => {
              const issues = (
                row.validation as {
                  issues?: Array<{ field: string; message: string; severity: string }>;
                }
              )?.issues;
              const mapped = (row.validation as { preview?: Record<string, unknown> })?.preview;
              return (
                <div key={String(row.portal_code)} className="rounded-lg border border-border p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="font-medium">{String(row.portal_name)}</h3>
                    <Badge>{String(row.status_label)}</Badge>
                    <Badge tone="default">{String(row.strategy).replaceAll("_", " ")}</Badge>
                    <Badge tone={row.mode === "demo" ? "brand" : "warning"}>
                      {String(row.mode)}
                    </Badge>
                  </div>
                  {issues?.length ? (
                    <ul className="mb-3 space-y-1 text-xs">
                      {issues.map((issue) => (
                        <li
                          key={`${issue.field}-${issue.message}`}
                          className={
                            issue.severity === "error" ? "text-destructive" : "text-warning"
                          }
                        >
                          {issue.field}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mb-3 text-xs text-success">No blocking validation errors.</p>
                  )}
                  <pre className="max-h-56 overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed">
                    {JSON.stringify(mapped ?? {}, null, 2)}
                  </pre>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <CardTitle>Publication history</CardTitle>
          <form className="flex flex-wrap items-end gap-2" action="/portal/distribution" method="get">
            <div className="space-y-1">
              <Label htmlFor="hist-q">Search</Label>
              <Input id="hist-q" name="q" defaultValue={historyMeta.q} placeholder="Title, code, external id" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="hist-status">Status</Label>
              <select
                id="hist-status"
                name="status"
                defaultValue={historyMeta.status}
                className="flex h-10 rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="all">All statuses</option>
                {[
                  "draft",
                  "validation_failed",
                  "queued",
                  "processing",
                  "awaiting_approval",
                  "published",
                  "rejected",
                  "failed",
                  "expired",
                  "delisted",
                  "demo_simulated",
                ].map((s) => (
                  <option key={s} value={s}>
                    {publishDisplayStatus(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="hist-portal">Portal</Label>
              <select
                id="hist-portal"
                name="portal"
                defaultValue={historyMeta.portal}
                className="flex h-10 rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="all">All portals</option>
                {portals.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="secondary">
              Apply filters
            </Button>
          </form>
        </CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Portal</th>
                  <th>Status</th>
                  <th>External ID</th>
                  <th>Updated</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {portalListings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-muted-foreground">
                      No distribution records yet.
                    </td>
                  </tr>
                ) : (
                  portalListings.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="font-medium">{row.title || row.listing_id}</div>
                        <div className="text-xs text-muted-foreground">{row.property_code}</div>
                      </td>
                      <td>{row.portal_code}</td>
                      <td>
                        <Badge tone={statusTone(row.status)}>
                          {publishDisplayStatus(row.status)}
                          {row.status === "demo_simulated" ? " · not live" : ""}
                        </Badge>
                      </td>
                      <td className="text-xs">{row.external_listing_id || "—"}</td>
                      <td>{formatDateTime(row.updated_at)}</td>
                      <td className="text-xs text-destructive">{row.last_error || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <p>
              {historyMeta.total} records · page {historyMeta.page} of {historyMeta.totalPages}
            </p>
            <div className="flex gap-2">
              <Link
                href={historyHref({ page: String(Math.max(1, historyMeta.page - 1)) })}
                className={cn(
                  "rounded-md border border-border px-3 py-1.5",
                  historyMeta.page <= 1 && "pointer-events-none opacity-40",
                )}
              >
                Previous
              </Link>
              <Link
                href={historyHref({
                  page: String(Math.min(historyMeta.totalPages, historyMeta.page + 1)),
                })}
                className={cn(
                  "rounded-md border border-border px-3 py-1.5",
                  historyMeta.page >= historyMeta.totalPages && "pointer-events-none opacity-40",
                )}
              >
                Next
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Background jobs</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Portal</th>
                  <th>Action</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-muted-foreground">
                      No publish jobs yet.
                    </td>
                  </tr>
                ) : (
                  jobs.map((job) => (
                    <tr key={job.id}>
                      <td>{formatDateTime(job.created_at)}</td>
                      <td>{job.portal_code}</td>
                      <td>{job.action}</td>
                      <td>
                        <Badge tone={job.status === "failed" ? "danger" : job.demo ? "brand" : "default"}>
                          {job.status}
                          {job.demo ? " · DEMO" : ""}
                        </Badge>
                      </td>
                      <td>{job.attempts}</td>
                      <td className="text-xs text-muted-foreground">{job.last_error || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent sync activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Portal</th>
                  <th>Action</th>
                  <th>Status</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {syncLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-muted-foreground">
                      No sync logs yet.
                    </td>
                  </tr>
                ) : (
                  syncLogs.map((log) => (
                    <tr key={log.id}>
                      <td>{formatDateTime(log.created_at)}</td>
                      <td>{log.portal_code}</td>
                      <td>{log.action}</td>
                      <td>
                        <Badge
                          tone={
                            log.status === "failed"
                              ? "danger"
                              : log.status === "demo"
                                ? "brand"
                                : "default"
                          }
                        >
                          {log.status}
                        </Badge>
                      </td>
                      <td className="text-xs text-muted-foreground">
                        {log.error_message || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
