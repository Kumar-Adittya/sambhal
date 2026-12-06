"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CampaignActions({
  campaignId,
  status,
}: {
  campaignId: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function setStatus(next: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", id: campaignId, status: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "READY" || status === "SCHEDULED" || status === "QUEUED" ? (
        <Button size="sm" disabled={busy} onClick={() => void setStatus("RUNNING")}>
          Start
        </Button>
      ) : null}
      {status === "RUNNING" ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void setStatus("PAUSED")}>
          Pause
        </Button>
      ) : null}
      {status === "PAUSED" ? (
        <Button size="sm" disabled={busy} onClick={() => void setStatus("RUNNING")}>
          Resume
        </Button>
      ) : null}
      {!["COMPLETED", "CANCELLED"].includes(status) ? (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void setStatus("CANCELLED")}
        >
          Cancel
        </Button>
      ) : null}
      {error ? <span className="text-xs text-red-600">{error}</span> : null}
    </div>
  );
}
