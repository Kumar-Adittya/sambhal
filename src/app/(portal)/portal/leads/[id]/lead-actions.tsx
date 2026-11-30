"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const STATUSES = [
  "new",
  "contacted",
  "interested",
  "qualified",
  "site_visit_scheduled",
  "site_visit_completed",
  "negotiation",
  "quotation_sent",
  "converted",
  "lost",
  "not_interested",
];

export function LeadActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          await fetch(`/api/leads/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: fd.get("status"),
              note: fd.get("note") || undefined,
            }),
          });
          router.refresh();
        });
      }}
    >
      <div>
        <Label htmlFor="status">Update status</Label>
        <select
          id="status"
          name="status"
          defaultValue={status}
          className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="note">Add note</Label>
        <textarea
          id="note"
          name="note"
          rows={3}
          className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          placeholder="Optional activity note"
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
