"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function TenantMetaActions({ accountId }: { accountId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(action: string, confirm = false) {
    setBusy(action);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/whatsapp/meta/tenants/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "sambhal" },
        body: JSON.stringify({ account_id: accountId, action, confirm }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        ok?: boolean;
        result?: { ok?: boolean };
      };
      if (!res.ok) {
        setMsg(json.message || json.error || `failed_${res.status}`);
        return;
      }
      setMsg(
        action === "diagnostics"
          ? json.result?.ok
            ? "Diagnostics OK"
            : "Diagnostics completed (see health)"
          : `${action} applied`,
      );
      router.refresh();
    } catch {
      setMsg("network_error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(busy)}
          onClick={() => run("diagnostics")}
        >
          {busy === "diagnostics" ? "…" : "Probe"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(busy)}
          onClick={() => run("request_reauth")}
        >
          Reauth
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(busy)}
          onClick={() => {
            if (window.confirm("Suspend this tenant WhatsApp connection?")) {
              void run("suspend", true);
            }
          }}
        >
          Suspend
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(busy)}
          onClick={() => {
            if (
              window.confirm(
                "Soft-disconnect (keep encrypted token)? Credentials will not be wiped.",
              )
            ) {
              void run("disconnect", true);
            }
          }}
        >
          Disconnect
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={Boolean(busy)}
          onClick={() => {
            if (
              window.confirm(
                "Disconnect AND purge encrypted access token? This cannot be undone without re-onboarding.",
              )
            ) {
              void run("disconnect_purge", true);
            }
          }}
        >
          Purge token
        </Button>
      </div>
      {msg ? <p className="text-[10px] text-[var(--muted-foreground)]">{msg}</p> : null}
    </div>
  );
}
