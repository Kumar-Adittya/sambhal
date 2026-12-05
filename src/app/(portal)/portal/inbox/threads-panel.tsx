"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { buildQuery } from "@/lib/list-query";

export type ThreadRow = {
  id: string;
  wa_id: string;
  customer_name: string | null;
  status: string;
  inbox_status: string | null;
  unread_count: number;
  last_message_at: string | null;
  labels: string[] | null;
  follow_up_required: boolean;
  assigned_to_user_id?: string | null;
  assignee_name?: string | null;
};

const PAGE_SIZE = 10;

function initials(name: string | null, waId: string) {
  const raw = (name || waId || "?").trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

function statusTone(status: string | null | undefined) {
  const s = (status || "open").toLowerCase();
  if (s === "pending") return "bg-[var(--warning-soft)] text-[var(--warning)]";
  if (s === "assigned") return "bg-[var(--brand-soft)] text-[var(--brand-soft-foreground)]";
  if (s === "resolved") return "bg-[var(--muted)] text-[var(--muted-foreground)]";
  return "bg-[var(--success-soft)] text-[var(--success)]";
}

export function ThreadsPanel({
  conversations,
  activeId,
  searchParams,
  filter,
  counts,
}: {
  conversations: ThreadRow[];
  activeId: string | undefined;
  searchParams: Record<string, string | string[] | undefined>;
  filter: string;
  counts: { all: number; mine: number; unassigned: number; unread: number };
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [localQ, setLocalQ] = useState("");

  const filteredLocal = useMemo(() => {
    const needle = localQ.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((c) =>
      [c.customer_name, c.wa_id, c.inbox_status, c.status, c.assignee_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle)),
    );
  }, [conversations, localQ]);

  const shown = useMemo(
    () => filteredLocal.slice(0, Math.max(PAGE_SIZE, visible)),
    [filteredLocal, visible],
  );
  const hasMore = shown.length < filteredLocal.length;

  const safeCounts = {
    all: counts?.all ?? conversations.length,
    mine: counts?.mine ?? 0,
    unassigned: counts?.unassigned ?? 0,
    unread: counts?.unread ?? 0,
  };
  const tabs = [
    { key: "all", label: `All ${safeCounts.all}` },
    { key: "mine", label: `Assigned to me ${safeCounts.mine}` },
    { key: "unassigned", label: `Unassigned ${safeCounts.unassigned}` },
    { key: "unread", label: `Unread ${safeCounts.unread}` },
  ] as const;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--muted)]/40">
      <div className="border-b border-[var(--border)] bg-[var(--card)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">Conversations</h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              {filteredLocal.length} in this view
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <a
                key={tab.key}
                href={`/portal/inbox${buildQuery(searchParams, { filter: tab.key, c: undefined })}`}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                }`}
              >
                {tab.label}
              </a>
            );
          })}
        </div>

        <label className="relative mt-3 block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input
            value={localQ}
            onChange={(e) => {
              setLocalQ(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            placeholder="Search conversations…"
            className="h-8 w-full rounded-md border border-[var(--border)] bg-[var(--background)] pl-8 pr-3 text-xs outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/25"
          />
        </label>
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="h-full space-y-0 overflow-y-auto pb-16">
          {shown.map((conv) => {
            const active = conv.id === activeId;
            const inbox = conv.inbox_status || (conv.status === "human" ? "open" : conv.status);
            return (
              <a
                key={conv.id}
                href={`/portal/inbox${buildQuery(searchParams, { c: conv.id })}`}
                className={`block border-b border-[var(--border)] px-4 py-3 transition-colors ${
                  active
                    ? "bg-[var(--brand-soft)]"
                    : "bg-[var(--card)] hover:bg-[var(--muted)]/60"
                }`}
              >
                <div className="flex gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      active
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "bg-[var(--brand-soft)] text-[var(--brand-soft-foreground)]"
                    }`}
                  >
                    {initials(conv.customer_name, conv.wa_id)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {conv.customer_name || conv.wa_id}
                      </p>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[10px] text-[var(--muted-foreground)]">
                          {formatDateTime(conv.last_message_at)}
                        </span>
                        {conv.unread_count > 0 ? (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[10px] font-semibold text-[var(--primary-foreground)]">
                            {conv.unread_count}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${statusTone(inbox)}`}
                      >
                        {inbox}
                      </span>
                      {conv.follow_up_required ? (
                        <span className="rounded-full bg-[var(--hot-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--hot)]">
                          Follow-up
                        </span>
                      ) : null}
                      {conv.assignee_name ? (
                        <span className="truncate text-[10px] text-[var(--muted-foreground)]">
                          {conv.assignee_name}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--muted-foreground)]">Unassigned</span>
                      )}
                    </div>
                  </div>
                </div>
              </a>
            );
          })}
          {shown.length === 0 ? (
            <p className="p-6 text-center text-sm text-[var(--muted-foreground)]">
              No conversations in this view.
            </p>
          ) : null}
        </div>

        {hasMore ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--card)] via-[var(--card)]/95 to-transparent px-3 pb-3 pt-10">
            <button
              type="button"
              className="pointer-events-auto w-full rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium text-[var(--foreground)] shadow-sm hover:bg-[var(--muted)]"
              onClick={() => setVisible((n) => n + PAGE_SIZE)}
            >
              Load more ({filteredLocal.length - shown.length} remaining)
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
