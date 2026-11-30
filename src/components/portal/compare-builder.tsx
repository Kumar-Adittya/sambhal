"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Listing } from "@/lib/types";

export function CompareBuilder({ listings, slug }: { listings: Listing[]; slug: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }

  function create() {
    start(async () => {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_ids: selected }),
      });
      const data = await res.json();
      const token = data.token || data.comparison?.share_token;
      if (token) window.open(`/site/${slug}/compare/${token}`, "_blank");
      router.refresh();
      setSelected([]);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {listings.map((l) => (
          <label key={l.id} className="flex items-start gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(l.id)}
              onChange={() => toggle(l.id)}
            />
            <span>
              <span className="font-medium">{l.title}</span>
              <span className="block text-[var(--muted-foreground)]">{l.locality}</span>
            </span>
          </label>
        ))}
      </div>
      <Button disabled={pending || selected.length < 2} onClick={create}>
        Create comparison ({selected.length}/4)
      </Button>
    </div>
  );
}
