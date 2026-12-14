"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { PortalModuleDef } from "@/lib/access/modules";

export function AgentAccessEditor({
  userId,
  agentName,
  onClose,
}: {
  userId: string;
  agentName: string;
  onClose?: () => void;
}) {
  const [catalog, setCatalog] = useState<PortalModuleDef[]>([]);
  const [ceiling, setCeiling] = useState<Record<string, boolean>>({});
  const [modules, setModules] = useState<Record<string, boolean>>({});
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    start(async () => {
      const res = await fetch(`/api/team/access?user_id=${encodeURIComponent(userId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not load access");
        return;
      }
      setCatalog(data.catalog || []);
      setCeiling(data.ceiling || {});
      setModules(data.modules || {});
      setLoaded(true);
    });
  }, [userId]);

  const groups = useMemo(() => {
    const map = new Map<string, PortalModuleDef[]>();
    for (const m of catalog) {
      const list = map.get(m.group) || [];
      list.push(m);
      map.set(m.group, list);
    }
    return [...map.entries()];
  }, [catalog]);

  function save() {
    setMsg(null);
    setError(null);
    start(async () => {
      const res = await fetch("/api/team/access", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-requested-with": "sambhal" },
        body: JSON.stringify({ user_id: userId, modules }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      setMsg("Agent module access saved.");
    });
  }

  if (!loaded && !error) {
    return <p className="text-sm text-muted-foreground">Loading access for {agentName}…</p>;
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Module access · {agentName}</p>
          <p className="text-xs text-muted-foreground">
            Only modules your dealership can use are available. Greyed items are off at dealer level.
          </p>
        </div>
        <div className="flex gap-2">
          {onClose ? (
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          ) : null}
          <Button type="button" size="sm" disabled={pending} onClick={save}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {msg ? <p className="text-xs text-emerald-700">{msg}</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="max-h-80 space-y-4 overflow-y-auto">
        {groups.map(([group, items]) => (
          <div key={group}>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {group}
            </p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {items.map((m) => {
                const allowed = Boolean(ceiling[m.key]);
                return (
                  <li key={m.key}>
                    <label
                      className={`flex items-start gap-2 rounded-md px-2 py-1 text-sm ${
                        allowed ? "hover:bg-card" : "opacity-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={allowed && Boolean(modules[m.key])}
                        disabled={pending || !allowed}
                        onChange={(e) =>
                          setModules((prev) => ({ ...prev, [m.key]: e.target.checked }))
                        }
                      />
                      <span className="font-medium">{m.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
