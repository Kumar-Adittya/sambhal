"use client";

import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { PortalModuleDef } from "@/lib/access/modules";

export function DealerAccessPanel({
  accountId,
  accountLabel,
  catalog,
  initialModules,
}: {
  accountId: string;
  accountLabel: string;
  catalog: PortalModuleDef[];
  initialModules: Record<string, boolean>;
}) {
  const [modules, setModules] = useState(initialModules);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, PortalModuleDef[]>();
    for (const m of catalog) {
      const list = map.get(m.group) || [];
      list.push(m);
      map.set(m.group, list);
    }
    return [...map.entries()];
  }, [catalog]);

  function toggle(key: string, enabled: boolean) {
    if (key === "settings") return;
    setModules((prev) => ({ ...prev, [key]: enabled }));
  }

  function save() {
    setMsg(null);
    setError(null);
    start(async () => {
      const res = await fetch("/api/admin/access", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account_id: accountId, modules: { ...modules, settings: true } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      setModules(data.modules || modules);
      setMsg("Dealer module access saved. Agents cannot keep modules you turned off.");
    });
  }

  function enableAllDealerDefaults() {
    const next = { ...modules };
    for (const m of catalog) next[m.key] = m.dealerDefault;
    next.settings = true;
    setModules(next);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Modules for {accountLabel}</h2>
          <p className="text-sm text-muted-foreground">
            Choose what this dealer account can open in the portal. Plan entitlements still apply
            on top. Settings stays on so the account cannot lock itself out.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={enableAllDealerDefaults}>
            Reset defaults
          </Button>
          <Button type="button" size="sm" disabled={pending} onClick={save}>
            {pending ? "Saving…" : "Save access"}
          </Button>
        </div>
      </div>
      {msg ? <p className="text-sm text-emerald-700">{msg}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="space-y-5">
        {groups.map(([group, items]) => (
          <section key={group} className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-3 text-sm font-semibold">{group}</h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((m) => (
                <li key={m.key}>
                  <label className="flex items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={Boolean(modules[m.key])}
                      disabled={pending || m.key === "settings"}
                      onChange={(e) => toggle(m.key, e.target.checked)}
                    />
                    <span>
                      <span className="font-medium text-foreground">{m.label}</span>
                      {m.feature ? (
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          Also needs plan: {m.feature}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
