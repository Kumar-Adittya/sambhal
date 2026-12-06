"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AdminVoiceCertificationActions() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      if (action === "run_exotel_health") {
        setMsg(
          data.ok
            ? `Health OK (http_attempted=${data.httpAttempted}, simulated=${data.simulated})`
            : `Health FAILED: ${data.error}`,
        );
      } else {
        setMsg("Recorded. Refresh page to see evidence.");
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={busy} onClick={() => void run("run_exotel_health")}>
        Run Exotel health
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void run("record_automated_suite")}
      >
        Mark automated suite run
      </Button>
      {msg ? <span className="text-xs text-[var(--muted-foreground)]">{msg}</span> : null}
    </div>
  );
}
