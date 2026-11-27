"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QrTemplatePicker } from "@/components/qr/qr-template-preview";
import { QrViewDialog } from "@/components/qr/qr-view-dialog";
import type { QrTemplateId } from "@/lib/qr-templates";

export function QrCreateForm({
  slug,
  listings,
}: {
  slug: string;
  listings: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"property" | "microsite" | "visiting_card">("property");
  const [templateId, setTemplateId] = useState<QrTemplateId>("classic");
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const suggestedUrl = useMemo(() => {
    if (kind === "property" && listingId) return `/site/${slug}/property/${listingId}`;
    return `/site/${slug}`;
  }, [kind, listingId, slug]);

  const [targetUrl, setTargetUrl] = useState(suggestedUrl);

  function onKindChange(next: typeof kind) {
    setKind(next);
    if (next === "property" && listingId) {
      setTargetUrl(`/site/${slug}/property/${listingId}`);
    } else {
      setTargetUrl(`/site/${slug}`);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          template_id: templateId,
          listing_id: kind === "property" ? listingId || undefined : undefined,
          target_url: targetUrl || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed to create QR");
        return;
      }
      setCreatedId(data.qr?.id || null);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>QR poster template</Label>
          <p className="text-xs text-[var(--muted)]">
            Preview with the eye icon before choosing.
          </p>
          <QrTemplatePicker value={templateId} onChange={setTemplateId} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="kind">Kind</Label>
          <select
            id="kind"
            value={kind}
            onChange={(e) => onKindChange(e.target.value as typeof kind)}
            className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
          >
            <option value="property">Property</option>
            <option value="microsite">Microsite</option>
            <option value="visiting_card">Visiting card</option>
          </select>
        </div>

        {kind === "property" && (
          <div className="space-y-1.5">
            <Label htmlFor="listing_id">Property</Label>
            <select
              id="listing_id"
              value={listingId}
              onChange={(e) => {
                setListingId(e.target.value);
                setTargetUrl(`/site/${slug}/property/${e.target.value}`);
              }}
              className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
              required
            >
              {listings.length === 0 ? (
                <option value="">No listings</option>
              ) : (
                listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="target_url">Target URL (scanned)</Label>
          <Input
            id="target_url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            required
          />
          <p className="text-[11px] text-[var(--muted)]">
            Opens property images and microsite dealer details when scanned.
          </p>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" disabled={pending || (kind === "property" && !listingId)} className="w-full">
          {pending ? "Creating…" : "Create QR"}
        </Button>
      </form>

      {createdId ? (
        <QrViewDialog qrId={createdId} onClose={() => setCreatedId(null)} />
      ) : null}
    </>
  );
}
