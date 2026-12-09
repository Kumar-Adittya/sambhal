"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type MergeSide = {
  id: string;
  name: string;
  created_at: string;
  archived: boolean;
  activityCount: number;
  values: Record<string, string>;
};

const LABELS: Record<string, string> = {
  name: "Name",
  mobile: "Mobile",
  whatsapp_number: "WhatsApp",
  email: "Email",
  status: "Stage",
  assigned_to_user_id: "Agent",
  listing_id: "Property",
  interested_type: "Property type",
  preferred_location: "Location",
  budget_min: "Budget from",
  budget_max: "Budget up to",
  intent: "Looking to",
  follow_up_at: "Follow-up",
  external_lead_id: "Portal lead ID",
  source: "Source",
  message: "Notes",
};

type Side = "a" | "b";

export function MergeForm({ a, b }: { a: MergeSide; b: MergeSide }) {
  const router = useRouter();
  // Default: keep the active record with more history (usually the original enquiry).
  const defaultKeep: Side = a.archived ? "b" : b.archived ? "a" : b.activityCount > a.activityCount ? "b" : "a";
  const [keep, setKeep] = useState<Side>(defaultKeep);
  const fields = Object.keys(LABELS);
  const conflicts = fields.filter((f) => (a.values[f] || "") !== (b.values[f] || ""));
  const [pick, setPick] = useState<Record<string, Side>>(() =>
    Object.fromEntries(
      conflicts.map((f) => [f, !a.values[f] ? "b" : !b.values[f] ? "a" : defaultKeep]),
    ),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sides = { a, b };
  const kept = sides[keep];
  const other = sides[keep === "a" ? "b" : "a"];
  const finalName = useMemo(() => sides[pick.name ?? keep].values.name || kept.name, [pick, keep]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setPending(true);
    setError(null);
    const choices: Record<string, "keep" | "merge"> = {};
    for (const f of conflicts) choices[f] = (pick[f] ?? keep) === keep ? "keep" : "merge";
    try {
      const res = await fetch("/api/leads/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keep_id: kept.id, merge_id: other.id, choices }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; keepId?: string };
      if (!res.ok) {
        setError(data.error || "Couldn't merge. Nothing was changed.");
        return;
      }
      router.push(`/portal/leads/${data.keepId}?merged=1`);
      router.refresh();
    } catch {
      setError("No connection. Nothing was changed.");
    } finally {
      setPending(false);
    }
  }

  const header = (s: Side) => {
    const l = sides[s];
    const isKept = keep === s;
    return (
      <label
        className={cn(
          "flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors",
          isKept ? "border-primary bg-brand-soft" : "border-border hover:bg-accent",
          l.archived && "cursor-not-allowed opacity-60",
        )}
      >
        <input
          type="radio"
          name="keep"
          className="mt-1 accent-[var(--primary)]"
          checked={isKept}
          disabled={l.archived}
          onChange={() => {
            setKeep(s);
            // Where both have a value, default to the record being kept.
            setPick((p) => {
              const next = { ...p };
              for (const f of conflicts) if (a.values[f] && b.values[f]) next[f] = s;
              return next;
            });
          }}
        />
        <span className="min-w-0">
          <span className="block font-medium">{l.name}</span>
          <span className="block text-xs text-muted-foreground">
            Added {l.created_at} · {l.activityCount} history entries
          </span>
          <span className="mt-1 flex gap-1">
            {isKept ? <Badge tone="brand">Keep this record</Badge> : <Badge>Will be archived</Badge>}
            {l.archived ? <Badge>Archived</Badge> : null}
          </span>
        </span>
      </label>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {header("a")}
        {header("b")}
      </div>

      <Card className="overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-36">Field</th>
                <th>{a.name}</th>
                <th>{b.name}</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => {
                const differs = conflicts.includes(f);
                if (!differs && !a.values[f]) return null;
                return (
                  <tr key={f}>
                    <td className="text-muted-foreground">{LABELS[f]}</td>
                    {(["a", "b"] as const).map((s) => {
                      const val = sides[s].values[f];
                      if (!differs) {
                        return (
                          <td key={s} className="text-muted-foreground">
                            {val}
                          </td>
                        );
                      }
                      const chosen = (pick[f] ?? keep) === s;
                      return (
                        <td key={s}>
                          <label className={cn("flex cursor-pointer items-start gap-2", !val && "text-muted-foreground")}>
                            <input
                              type="radio"
                              name={`f-${f}`}
                              className="mt-1 accent-[var(--primary)]"
                              checked={chosen}
                              onChange={() => setPick((p) => ({ ...p, [f]: s }))}
                            />
                            <span className={cn("min-w-0 break-words", chosen && "font-medium")}>{val || "Empty"}</span>
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {conflicts.length === 0 ? (
          <p className="px-5 py-3 text-sm text-muted-foreground">All details are the same. Merging just combines their history.</p>
        ) : null}
      </Card>

      <div className="rounded-lg border border-border bg-muted px-4 py-3 text-sm">
        <p className="flex flex-wrap items-center gap-1.5">
          <b>{other.name}</b> <ArrowRight className="h-4 w-4" aria-hidden /> <b>{finalName}</b>
        </p>
        <ul className="mt-1 list-disc pl-5 text-muted-foreground">
          <li>{other.activityCount} history entries, and any visits, quotations, chats and callbacks, move to the kept lead.</li>
          <li>&quot;{other.name}&quot; is archived as merged. Its old values are saved in the kept lead&apos;s history.</li>
        </ul>
      </div>

      {error ? (
        <p className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={pending || kept.archived}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {pending ? "Merging…" : "Merge leads"}
        </Button>
      </div>
    </div>
  );
}
