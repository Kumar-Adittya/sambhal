"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

export function CompareBuilder({
  listings,
}: {
  listings: { id: string; title: string; property_code: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--muted-foreground)]">Pick 2–4 listings to compare.</p>
      <div className="grid gap-2 md:grid-cols-2">
        {listings.map((l) => {
          const on = selected.includes(l.id);
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => toggle(l.id)}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${
                on ? "border-[var(--primary)] bg-[var(--brand-soft)]" : "border-[var(--border)] bg-card"
              }`}
            >
              <span className="font-mono text-xs">{l.property_code}</span>
              <div className="font-medium">{l.title}</div>
            </button>
          );
        })}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        disabled={pending}
        onClick={() => {
          setError(null);
          if (selected.length < 2 || selected.length > 4) {
            setError("Select between 2 and 4 listings");
            return;
          }
          start(async () => {
            await fetch("/api/compare", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ listing_ids: selected }),
            });
            setSelected([]);
            router.refresh();
          });
        }}
      >
        {pending ? "Creating…" : "Create comparison"}
      </Button>
    </div>
  );
}
