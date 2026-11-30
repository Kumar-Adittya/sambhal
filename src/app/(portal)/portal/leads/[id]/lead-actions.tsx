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

type Agent = { id: string; name: string };

export function LeadActions({
  id,
  status,
  assignedToUserId,
  followUpAt,
  agents,
}: {
  id: string;
  status: string;
  assignedToUserId?: string | null;
  followUpAt?: string | null;
  agents: Agent[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const followDefault = followUpAt
    ? new Date(followUpAt).toISOString().slice(0, 16)
    : "";

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const assignee = String(fd.get("assigned_to_user_id") || "");
        const follow = String(fd.get("follow_up_at") || "");
        start(async () => {
          await fetch(`/api/leads/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: fd.get("status"),
              note: fd.get("note") || undefined,
              assigned_to_user_id: assignee === "" ? null : assignee,
              follow_up_at: follow ? new Date(follow).toISOString() : undefined,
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
          className="mt-1 flex h-10 w-full rounded-md border border-border px-3 text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="assigned_to_user_id">Assign agent</Label>
        <select
          id="assigned_to_user_id"
          name="assigned_to_user_id"
          defaultValue={assignedToUserId || ""}
          className="mt-1 flex h-10 w-full rounded-md border border-border px-3 text-sm"
        >
          <option value="">Unassigned</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="follow_up_at">Follow-up reminder</Label>
        <input
          id="follow_up_at"
          name="follow_up_at"
          type="datetime-local"
          defaultValue={followDefault}
          className="mt-1 flex h-10 w-full rounded-md border border-border px-3 text-sm"
        />
      </div>
      <div>
        <Label htmlFor="note">Add note</Label>
        <textarea
          id="note"
          name="note"
          rows={3}
          className="mt-1 w-full rounded-md border border-border px-3 py-2 text-sm"
          placeholder="Optional activity note"
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
