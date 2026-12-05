"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
};

const PAGE_SIZE = 10;

export function ThreadsPanel({
  conversations,
  activeId,
  searchParams,
}: {
  conversations: ThreadRow[];
  activeId: string | undefined;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const shown = useMemo(
    () => conversations.slice(0, Math.max(PAGE_SIZE, visible)),
    [conversations, visible],
  );
  const hasMore = shown.length < conversations.length;

  return (
    <div className="relative flex max-h-[70vh] flex-col">
      <div className="flex-1 space-y-1 overflow-y-auto pb-14">
        {shown.map((conv) => (
          <a
            key={conv.id}
            href={`/portal/inbox${buildQuery(searchParams, { c: conv.id })}`}
            className={`block rounded-lg px-3 py-2 text-sm ${
              conv.id === activeId
                ? "bg-[var(--brand-soft)] text-[var(--primary)]"
                : "hover:bg-[var(--muted)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-medium">{conv.customer_name || conv.wa_id}</p>
              {conv.unread_count > 0 && <Badge tone="hot">{conv.unread_count}</Badge>}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {conv.inbox_status || conv.status}
              {conv.follow_up_required ? " · follow-up" : ""} ·{" "}
              {formatDateTime(conv.last_message_at)}
            </p>
            {(conv.labels || []).length > 0 && (
              <p className="truncate text-[10px] text-[var(--muted-foreground)]">
                {(conv.labels || []).join(", ")}
              </p>
            )}
          </a>
        ))}
      </div>

      {hasMore && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--card)] via-[var(--card)]/95 to-transparent px-2 pb-2 pt-10">
          <button
            type="button"
            className="pointer-events-auto w-full rounded-md border border-[var(--primary)]/30 bg-[var(--brand-soft)] px-3 py-2 text-sm font-medium text-[var(--primary)] shadow-sm backdrop-blur hover:opacity-90"
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
          >
            Load more older threads ({conversations.length - shown.length} remaining)
          </button>
        </div>
      )}

      {!hasMore && conversations.length > PAGE_SIZE && (
        <p className="px-3 py-2 text-center text-xs text-[var(--muted-foreground)]">
          Showing all {conversations.length} threads
        </p>
      )}
    </div>
  );
}
