"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function QrPanel({
  slug,
  listings,
}: {
  slug: string;
  listings: { id: string; title: string }[];
}) {
  const [kind, setKind] = useState<"property" | "microsite" | "visiting_card">("property");
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function generate() {
    start(async () => {
      const res = await fetch("/api/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, listing_id: kind === "property" ? listingId : null, slug }),
      });
      const data = await res.json();
      setDataUrl(data.dataUrl || data.png || null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className="h-10 rounded-md border border-[var(--border)] px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value as never)}>
          <option value="property">Property</option>
          <option value="microsite">Microsite</option>
          <option value="visiting_card">Visiting card</option>
        </select>
        {kind === "property" && (
          <select className="h-10 rounded-md border border-[var(--border)] px-3 text-sm" value={listingId} onChange={(e) => setListingId(e.target.value)}>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        )}
        <Button disabled={pending} onClick={generate}>Generate PNG</Button>
      </div>
      {dataUrl && (
        <div className="rounded-xl border border-[var(--border)] bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dataUrl} alt="QR code" className="h-48 w-48" />
          <a href={dataUrl} download="sambhal-qr.png" className="mt-2 inline-block text-sm text-[var(--primary)]">
            Download PNG
          </a>
        </div>
      )}
    </div>
  );
}
