"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function BrochureActions({ listings }: { listings: { id: string; title: string }[] }) {
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      <select className="h-10 rounded-md border border-[var(--border)] px-3 text-sm" value={listingId} onChange={(e) => setListingId(e.target.value)}>
        {listings.map((l) => (
          <option key={l.id} value={l.id}>{l.title}</option>
        ))}
      </select>
      <Button
        disabled={pending || !listingId}
        onClick={() =>
          start(async () => {
            await fetch("/api/brochures", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ listing_id: listingId }),
            });
            router.refresh();
          })
        }
      >
        Generate
      </Button>
    </div>
  );
}
