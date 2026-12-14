"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PropertyMatch } from "@/lib/leads/property-recommendations";

export function PropertyMatches({ leadId }: { leadId: string }) {
  const [matches, setMatches] = useState<PropertyMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/leads/recommendations?lead_id=${leadId}`);
        const data = await res.json();
        if (!cancelled) setMatches((data.matches || []).slice(0, 2));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  async function share(listingId: string) {
    setPending(listingId);
    setMessage(null);
    try {
      const res = await fetch("/api/leads/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: leadId, listing_id: listingId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.message || data.error || "Share failed");
      } else {
        setMessage(
          data.simulated
            ? `Demo simulated (${data.delivery_status}) — not delivered to Meta`
            : `WhatsApp ${data.delivery_status}`,
        );
      }
    } finally {
      setPending(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading matching inventory…</p>;
  }

  if (!matches.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No inventory matches for this lead&apos;s budget, location, type, or BHK preferences.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      {matches.map((m) => (
        <div
          key={m.listing_id}
          className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
        >
          <div>
            <p className="font-medium">{m.title}</p>
            <p className="text-xs text-muted-foreground">
              {[m.locality, m.city, m.bhk ? `${m.bhk} BHK` : null, m.listing_type]
                .filter(Boolean)
                .join(" · ")}
              {m.price != null ? ` · ₹${Number(m.price).toLocaleString("en-IN")}` : ""}
            </p>
            <p className="text-[10px] text-muted-foreground">
              Match {m.match_score}: {m.match_reasons.join(", ")}
            </p>
            <a
              href={m.microsite_url}
              className="text-xs text-primary underline"
              target="_blank"
              rel="noreferrer"
            >
              Microsite link
            </a>
          </div>
          <Button
            size="sm"
            disabled={pending === m.listing_id}
            onClick={() => share(m.listing_id)}
          >
            Share on WhatsApp
          </Button>
        </div>
      ))}
    </div>
  );
}
