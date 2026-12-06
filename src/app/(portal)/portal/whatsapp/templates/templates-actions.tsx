"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

export function WaTemplatesActions({ syncedAt }: { syncedAt: string | null }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function sync() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/whatsapp/templates/sync", { method: "POST" });
      const json = (await res.json()) as {
        ok?: boolean;
        synced?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setMessage(json.error || "sync_failed");
        return;
      }
      setMessage(`Synced ${json.synced ?? 0} templates.`);
      window.location.reload();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Button type="button" disabled={pending} onClick={sync}>
        Sync from Meta
      </Button>
      <span className="text-[var(--muted-foreground)]">
        Last sync: {syncedAt || "never"}
      </span>
      {message ? <span className="text-[var(--muted-foreground)]">{message}</span> : null}
    </div>
  );
}
