"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
type ListingOption = { id: string; title: string; property_code?: string | null };

/** ISO instant → value for a datetime-local input, in the browser's own clock. */
function toLocalInput(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ERRORS: Record<string, string> = {
  visit_time_required: "Pick a visit date and time to schedule the site visit.",
  invalid_visit_time: "That visit date and time isn't valid.",
  invalid_assignee: "That agent can't be assigned.",
};

export function LeadActions({
  id,
  status,
  assignedToUserId,
  followUpAt,
  agents,
  listings = [],
  listingId,
  nextVisitAt,
}: {
  id: string;
  status: string;
  assignedToUserId?: string | null;
  followUpAt?: string | null;
  agents: Agent[];
  listings?: ListingOption[];
  listingId?: string | null;
  nextVisitAt?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selectedStatus, setSelectedStatus] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const showVisit = selectedStatus === "site_visit_scheduled";

  const followDefault = toLocalInput(followUpAt);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const assignee = String(fd.get("assigned_to_user_id") || "");
        const follow = String(fd.get("follow_up_at") || "");
        const visitAt = String(fd.get("visit_at") || "");
        const visitListing = String(fd.get("visit_listing_id") || "");
        // Only (re)book when the time is new, so saving a note doesn't move the visit.
        const visitChanged = showVisit && visitAt !== "" && visitAt !== toLocalInput(nextVisitAt);
        setError(null);
        setSaved(false);
        start(async () => {
          const res = await fetch(`/api/leads/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: fd.get("status"),
              note: fd.get("note") || undefined,
              assigned_to_user_id: assignee === "" ? null : assignee,
              follow_up_at:
                follow && follow !== followDefault ? new Date(follow).toISOString() : undefined,
              visit_at: visitChanged ? new Date(visitAt).toISOString() : undefined,
              visit_listing_id: visitChanged && visitListing ? visitListing : undefined,
            }),
          });
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            setError(ERRORS[data.error ?? ""] ?? "Could not save. Please try again.");
            return;
          }
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <div>
        <Label htmlFor="status">Update status</Label>
        <select
          id="status"
          name="status"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="mt-1 flex h-10 w-full rounded-md border border-border px-3 text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      {showVisit ? (
        <div className="space-y-3 rounded-md border border-border bg-muted p-3">
          <div>
            <Label htmlFor="visit_at">Visit date and time</Label>
            <input
              id="visit_at"
              name="visit_at"
              type="datetime-local"
              required
              defaultValue={toLocalInput(nextVisitAt)}
              className="mt-1 flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </div>
          <div>
            <Label htmlFor="visit_listing_id">Property</Label>
            <select
              id="visit_listing_id"
              name="visit_listing_id"
              defaultValue={listingId || ""}
              className="mt-1 flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="">No specific property</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.property_code ? `${l.property_code} · ${l.title}` : l.title}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-muted-foreground">
            {nextVisitAt
              ? "Changing the time reschedules this lead's visit."
              : "Saving adds this visit to Site visits and the dashboard."}
          </p>
        </div>
      ) : null}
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
      {error ? (
        <p role="alert" className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : saved && !pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
