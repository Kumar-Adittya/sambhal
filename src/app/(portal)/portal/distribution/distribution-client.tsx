"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { formatDateTime, formatInr } from "@/lib/utils";
import { publishDisplayStatus } from "@/lib/integrations/portals/types";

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
  account: { status_label: string; mode: string; can_publish: boolean };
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

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DistributionClient({
  listings,
  portals,
  portalListings,
  syncLogs,
}: {
  listings: ListingOption[];
  portals: PortalOption[];
  portalListings: PortalListing[];
  syncLogs: SyncLog[];
}) {
  const router = useRouter();
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [selected, setSelected] = useState<string[]>(portals.map((p) => p.code));
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [filterListing, setFilterListing] = useState(false);

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId],
  );

  const tracked = useMemo(() => {
    if (!filterListing || !listingId) return portalListings;
    return portalListings.filter((row) => row.listing_id === listingId);
  }, [filterListing, listingId, portalListings]);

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
            (r: { portal_name: string; status_label: string; demo?: boolean; status?: string }) =>
              `${r.portal_name}: ${r.status_label}${
                r.demo || r.status === "demo_simulated" ? " (demo — not live)" : ""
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

  if (listings.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-sm text-[var(--muted)]">
          No inventory listings yet. Add a property under Inventory before distributing to portals.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {message ? (
        <p className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm">
          {message}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Publish property to portals</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="listing">Property</Label>
              <select
                id="listing"
                className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.property_code} · {l.title}
                  </option>
                ))}
              </select>
              {selectedListing ? (
                <p className="text-xs text-[var(--muted)]">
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
                      className={`rounded-md border px-3 py-1.5 text-left text-xs transition ${
                        on
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "border-[var(--line)] text-[var(--muted)]"
                      }`}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="mt-0.5 block opacity-70">
                        {p.account.status_label} · {p.strategy.replaceAll("_", " ")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("preview")}
            >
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

          <p className="text-xs text-[var(--muted)]">
            Strategies: REST API, authorized XML feed, authorized CSV export, and manual workflow.
            Demo Mode never shows as “Published”. Live submits stay Publishing Pending until a
            confirmed partner response exists. Exports are labeled export-only.
          </p>
        </CardContent>
      </Card>

      {previewRows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="font-display">Portal-specific preview</CardTitle>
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
                <div
                  key={String(row.portal_code)}
                  className="rounded-lg border border-[var(--line)] p-4"
                >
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
                            issue.severity === "error" ? "text-red-700" : "text-amber-700"
                          }
                        >
                          {issue.field}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mb-3 text-xs text-emerald-700">No blocking validation errors.</p>
                  )}
                  <pre className="max-h-56 overflow-auto rounded-md bg-[var(--surface-2)] p-3 text-[11px] leading-relaxed">
                    {JSON.stringify(mapped ?? {}, null, 2)}
                  </pre>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="font-display">Publishing tracker</CardTitle>
          <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <input
              type="checkbox"
              checked={filterListing}
              onChange={(e) => setFilterListing(e.target.checked)}
            />
            Only selected property
          </label>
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
                {tracked.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-[var(--muted)]">
                      No distribution requests yet.
                    </td>
                  </tr>
                ) : (
                  tracked.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="font-medium">{row.title || row.listing_id}</div>
                        <div className="text-xs text-[var(--muted)]">{row.property_code}</div>
                      </td>
                      <td>{row.portal_code}</td>
                      <td>
                        <Badge
                          tone={
                            row.status === "published"
                              ? "success"
                              : row.status === "failed"
                                ? "danger"
                                : row.status === "demo_simulated"
                                  ? "brand"
                                  : "warning"
                          }
                        >
                          {publishDisplayStatus(row.status as never)}
                          {row.status === "demo_simulated" ? " · not live" : ""}
                        </Badge>
                      </td>
                      <td className="text-xs">{row.external_listing_id || "—"}</td>
                      <td>{formatDateTime(row.updated_at)}</td>
                      <td className="text-xs text-red-700">{row.last_error || "—"}</td>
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
          <CardTitle className="font-display">Recent sync activity</CardTitle>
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
                    <td colSpan={5} className="text-[var(--muted)]">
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
                      <td className="text-xs text-[var(--muted)]">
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
