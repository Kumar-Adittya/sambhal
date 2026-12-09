"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Impact = { activities: number; visits: number; quotations: number; callbacks: number; conversations: number };

export function ReactivateButton({ leadId, size = "sm" }: { leadId: string; size?: "sm" | "default" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/archive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "follow_up_required" }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setError(data.error || "Couldn't bring it back");
      else router.refresh();
    } catch {
      setError("No connection");
    } finally {
      setPending(false);
    }
  }
  return (
    <span className="inline-flex flex-col items-end">
      <Button size={size} variant="outline" onClick={run} disabled={pending} title="Move back to Leads as Follow-up Required">
        {pending ? <Loader2 className="animate-spin" /> : <RotateCcw />} Bring back
      </Button>
      {error ? <span className="mt-1 text-xs text-destructive">{error}</span> : null}
    </span>
  );
}

export function DeleteForeverButton({ leadId, leadName, after }: { leadId: string; leadName: string; after?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [impact, setImpact] = useState<Impact | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTyped("");
    setError(null);
    setImpact(null);
    setLoadFailed(false);
    fetch(`/api/leads/${leadId}/archive`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { impact: Impact }) => setImpact(d.impact))
      .catch(() => setLoadFailed(true));
  }, [open, leadId]);

  const matches = typed.trim().toLowerCase() === leadName.trim().toLowerCase();

  async function run() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm_name: typed }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Couldn't delete");
        return;
      }
      setOpen(false);
      if (after) router.push(after);
      router.refresh();
    } catch {
      setError("No connection. Nothing was deleted.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive-soft" onClick={() => setOpen(true)}>
        <Trash2 /> Delete forever
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {leadName} forever?</DialogTitle>
            <DialogDescription>This can&apos;t be undone.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3 text-sm">
            {impact ? (
              <ul className="space-y-1 rounded-md bg-muted px-3 py-2">
                <li>
                  <b>Deleted:</b> the lead and its {impact.activities} notes / history entries.
                </li>
                <li>
                  <b>Kept, but no longer linked:</b> {impact.visits} visits, {impact.quotations} quotations, {impact.callbacks} callbacks,{" "}
                  {impact.conversations} chats.
                </li>
              </ul>
            ) : loadFailed ? (
              <p className="text-destructive">Couldn&apos;t load what will be affected.</p>
            ) : (
              <p className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Checking linked records…
              </p>
            )}
            <label className="block space-y-1.5">
              <span>
                Type <b>{leadName}</b> to confirm
              </span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </label>
            {error ? <p className="text-destructive" role="alert">{error}</p> : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={!matches || pending} onClick={run}>
              {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
