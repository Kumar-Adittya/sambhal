"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/utils";

export function CompareForm({
  listings,
}: {
  listings: { id: string; title: string; price: number; locality: string }[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_ids: selected }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed");
        return;
      }
      setSelected([]);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--muted-foreground)]">Select 2–4 properties ({selected.length}/4)</p>
      <div className="max-h-80 space-y-2 overflow-y-auto">
        {listings.map((l) => {
          const on = selected.includes(l.id);
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => toggle(l.id)}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                on
                  ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                  : "border-[var(--border)] hover:bg-[var(--muted)]"
              }`}
            >
              <p className="font-medium">{l.title}</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                {formatInr(l.price)} · {l.locality}
              </p>
            </button>
          );
        })}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        type="button"
        disabled={pending || selected.length < 2}
        onClick={submit}
        className="w-full"
      >
        {pending ? "Creating…" : "Create comparison"}
      </Button>
    </div>
  );
}
