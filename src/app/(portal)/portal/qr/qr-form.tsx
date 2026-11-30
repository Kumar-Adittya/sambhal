"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, CreditCard, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QrTemplatePicker } from "@/components/qr/qr-template-preview";
import { QrViewDialog } from "@/components/qr/qr-view-dialog";
import type { QrTemplateId } from "@/lib/qr-templates";

type QrKind = "property" | "microsite" | "visiting_card";

const KIND_OPTIONS: {
  id: QrKind;
  label: string;
  blurb: string;
  icon: typeof Building2;
  defaultTemplate: QrTemplateId;
}[] = [
  {
    id: "property",
    label: "Property",
    blurb: "Opens one listing with photos, price, and enquiry CTAs.",
    icon: Building2,
    defaultTemplate: "classic",
  },
  {
    id: "microsite",
    label: "Microsite",
    blurb: "Opens your full dealer microsite home page.",
    icon: Globe,
    defaultTemplate: "board",
  },
  {
    id: "visiting_card",
    label: "Visiting card",
    blurb: "Dealer contact card that scans to your microsite.",
    icon: CreditCard,
    defaultTemplate: "card",
  },
];

export function QrCreateForm({
  slug,
  listings,
}: {
  slug: string;
  listings: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<QrKind>("property");
  const [templateId, setTemplateId] = useState<QrTemplateId>("classic");
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  function targetFor(nextKind: QrKind, nextListingId: string) {
    if (nextKind === "property" && nextListingId) {
      return `/site/${slug}/property/${nextListingId}`;
    }
    return `/site/${slug}`;
  }

  const [targetUrl, setTargetUrl] = useState(targetFor("property", listingId));
  const selectedKind = KIND_OPTIONS.find((k) => k.id === kind) || KIND_OPTIONS[0];

  function onKindChange(next: QrKind) {
    const meta = KIND_OPTIONS.find((k) => k.id === next) || KIND_OPTIONS[0];
    setKind(next);
    setTemplateId(meta.defaultTemplate);
    setTargetUrl(targetFor(next, listingId));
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
        <div className="space-y-2">
          <Label>QR kind</Label>
          <p className="text-xs text-[var(--muted-foreground)]">
            Choose what the scan opens — property page, full microsite, or visiting card.
          </p>
          <div className="grid gap-2">
            {KIND_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = kind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onKindChange(opt.id)}
                  className={`flex items-start gap-3 rounded-lg border p-3 text-left transition ${
                    selected
                      ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                      : "border-[var(--border)] hover:border-[var(--primary)]"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
                      selected ? "bg-[var(--primary)] text-white" : "bg-[var(--muted)] text-[var(--primary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{opt.label}</span>
                    <span className="mt-0.5 block text-[11px] text-[var(--muted-foreground)]">{opt.blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Poster template</Label>
          <p className="text-xs text-[var(--muted-foreground)]">
            Suggested for {selectedKind.label}:{" "}
            <span className="font-medium text-[var(--foreground)]">{selectedKind.defaultTemplate}</span>.
            Preview with the eye icon before choosing.
          </p>
          <QrTemplatePicker value={templateId} onChange={setTemplateId} />
        </div>

        {kind === "property" && (
          <div className="space-y-1.5">
            <Label htmlFor="create_listing_id">Property</Label>
            <select
              id="create_listing_id"
              value={listingId}
              onChange={(e) => {
                setListingId(e.target.value);
                setTargetUrl(targetFor("property", e.target.value));
              }}
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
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

        {kind === "microsite" && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs text-[var(--muted-foreground)]">
            Scan opens <span className="font-mono text-[var(--foreground)]">/site/{slug}</span> — your
            published microsite with listings and branding.
          </div>
        )}

        {kind === "visiting_card" && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs text-[var(--muted-foreground)]">
            Prints as a dealer contact card. Scan still opens{" "}
            <span className="font-mono text-[var(--foreground)]">/site/{slug}</span> so customers see your
            microsite details.
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="create_target_url">Target URL (scanned)</Label>
          <Input
            id="create_target_url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            required
          />
          <p className="text-[11px] text-[var(--muted-foreground)]">{selectedKind.blurb}</p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button
          type="submit"
          disabled={pending || (kind === "property" && !listingId)}
          className="w-full"
        >
          {pending
            ? "Creating…"
            : `Create ${selectedKind.label} QR`}
        </Button>
      </form>

      {createdId ? (
        <QrViewDialog qrId={createdId} onClose={() => setCreatedId(null)} />
      ) : null}
    </>
  );
}
