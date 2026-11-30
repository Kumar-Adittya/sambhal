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

export function DistributionClient({
  listings,
  portals,
  portalListings,
}: {
  listings: ListingOption[];
  portals: PortalOption[];
  portalListings: PortalListing[];
}) {
  const router = useRouter();
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [selected, setSelected] = useState<string[]>(portals.map((p) => p.code));
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId],
  );

  function togglePortal(code: string) {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function call(action: "preview" | "publish" | "update" | "delist" | "retry") {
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
      } else {
        setPreview(null);
        const labels = (data.results || [])
          .map(
            (r: { portal_name: string; status_label: string; demo?: boolean }) =>
              `${r.portal_name}: ${r.status_label}${r.demo ? " (demo)" : ""}`,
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
              <Label>Connected portals</Label>
              <div className="flex flex-wrap gap-2">
                {portals.map((p) => {
                  const on = selected.includes(p.code);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => togglePortal(p.code)}
                      className={`rounded-md border px-3 py-1.5 text-xs transition ${
                        on
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "border-[var(--line)] text-[var(--muted)]"
                      }`}
                    >
                      {p.name}
                      <span className="ml-2 opacity-70">{p.account.status_label}</span>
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
              variant="danger"
              disabled={busy || !listingId || selected.length === 0}
              onClick={() => call("delist")}
            >
              Request delist
            </Button>
          </div>

          <p className="text-xs text-[var(--muted)]">
            Demo Mode never shows as “Published”. Live submits stay Publishing Pending until a
            confirmed partner response exists.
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
              const issues = (row.validation as { issues?: Array<{ field: string; message: string; severity: string }> })
                ?.issues;
              const mapped = (row.validation as { preview?: Record<string, unknown> })?.preview;
              return (
                <div key={String(row.portal_code)} className="rounded-lg border border-[var(--line)] p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="font-medium">{String(row.portal_name)}</h3>
                    <Badge>{String(row.status_label)}</Badge>
                    <Badge tone="default">{String(row.strategy).replaceAll("_", " ")}</Badge>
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
        <CardHeader>
          <CardTitle className="font-display">Publishing tracker</CardTitle>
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
                    <td colSpan={6} className="text-[var(--muted)]">
                      No distribution requests yet.
                    </td>
                  </tr>
                ) : (
                  portalListings.map((row) => (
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
    </div>
  );
}
