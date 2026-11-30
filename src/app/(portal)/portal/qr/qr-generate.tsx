"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

export function QrGenerate({
  listings,
  slug,
}: {
  listings: { id: string; title: string; property_code: string }[];
  slug: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const listing_id = String(fd.get("listing_id") || "") || undefined;
          const kind = String(fd.get("kind") || "property");
          start(async () => {
            const res = await fetch("/api/qr", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                listing_id,
                kind,
                target_url:
                  kind === "microsite"
                    ? `/site/${slug}`
                    : listing_id
                      ? `/site/${slug}/property/${listing_id}`
                      : `/site/${slug}`,
              }),
            });
            const data = await res.json();
            if (data.dataUrl) setPreview(data.dataUrl);
            router.refresh();
          });
        }}
      >
        <div>
          <label className="text-xs text-[var(--muted-foreground)]">Kind</label>
          <select name="kind" className="mt-1 flex h-10 rounded-md border border-[var(--border)] px-3 text-sm" defaultValue="property">
            <option value="property">Property</option>
            <option value="microsite">Microsite</option>
            <option value="visiting_card">Visiting card</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-[var(--muted-foreground)]">Listing</label>
          <select name="listing_id" className="mt-1 flex h-10 min-w-[220px] rounded-md border border-[var(--border)] px-3 text-sm" defaultValue="">
            <option value="">None / microsite</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.property_code} · {l.title}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Generating…" : "Generate QR"}
        </Button>
      </form>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Generated QR" className="h-40 w-40 rounded border border-[var(--border)] bg-white p-2" />
      ) : null}
    </div>
  );
}

export function QrPreviewButton({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => {
          start(async () => {
            const res = await fetch(`/api/qr?url=${encodeURIComponent(url)}`);
            const data = await res.json();
            setSrc(data.dataUrl || null);
          });
        }}
      >
        PNG
      </Button>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="QR" className="h-12 w-12 rounded border border-[var(--border)]" />
      ) : null}
    </div>
  );
}
