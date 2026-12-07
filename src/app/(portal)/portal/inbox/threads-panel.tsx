"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flag, Search, UserRound } from "lucide-react";
import { buildQuery } from "@/lib/list-query";
import { cn } from "@/lib/utils";
import { listStamp } from "./inbox-format";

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
  preview_body?: string | null;
};

function initials(name: string | null, waId: string) {
  const raw = (name || waId || "?").trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

function statusTone(status: string | null | undefined) {
  const s = (status || "open").toLowerCase();
  if (s === "pending") return "bg-warning-soft text-warning";
  if (s === "assigned") return "bg-brand-soft text-brand-soft-foreground";
  if (s === "resolved") return "bg-muted text-muted-foreground";
  if (s === "bot") return "bg-muted text-foreground";
  return "bg-success-soft text-success";
}

export function ThreadsPanel({
  conversations,
  activeId,
  searchParams,
  filter,
  status = "all",
  initialQ = "",
  counts,
  nextOffset: initialNextOffset,
  total: initialTotal,
}: {
  conversations: ThreadRow[];
  activeId: string | undefined;
  searchParams: Record<string, string | string[] | undefined>;
  filter: string;
  status?: string;
  initialQ?: string;
  counts: { all: number; mine: number; unassigned: number; unread: number };
  nextOffset?: number | null;
  total?: number;
}) {
  const router = useRouter();
  const [localQ, setLocalQ] = useState(initialQ);
  const [rows, setRows] = useState(conversations);
  const [nextOffset, setNextOffset] = useState<number | null>(initialNextOffset ?? null);
  const [total, setTotal] = useState(initialTotal ?? conversations.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setRows(conversations);
    setNextOffset(initialNextOffset ?? null);
    setTotal(initialTotal ?? conversations.length);
  }, [conversations, initialNextOffset, initialTotal]);

  useEffect(() => {
    setLocalQ(initialQ);
  }, [initialQ]);

  // Debounced server search via URL (preserves SSR + filter tabs).
  useEffect(() => {
    const handle = setTimeout(() => {
      const current = (initialQ || "").trim();
      const next = localQ.trim();
      if (next === current) return;
      startTransition(() => {
        router.push(
          `/portal/inbox${buildQuery(searchParams, {
            q: next || undefined,
            c: undefined,
          })}`,
        );
      });
    }, 350);
    return () => clearTimeout(handle);
  }, [localQ, initialQ, router, searchParams]);

  const safeCounts = {
    all: counts?.all ?? total,
    mine: counts?.mine ?? 0,
    unassigned: counts?.unassigned ?? 0,
    unread: counts?.unread ?? 0,
  };
  const tabs = [
    { key: "all", label: "All", title: "All conversations", count: safeCounts.all },
    { key: "mine", label: "Mine", title: "Assigned to me", count: safeCounts.mine },
    { key: "unassigned", label: "Unassigned", title: "Unassigned", count: safeCounts.unassigned },
    { key: "unread", label: "Unread", title: "Unread", count: safeCounts.unread },
  ] as const;

  const hasMore = nextOffset != null;

  async function loadMore() {
    if (nextOffset == null || loadingMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        filter,
        status,
        limit: "40",
        offset: String(nextOffset),
      });
      if (localQ.trim()) params.set("q", localQ.trim());
      const res = await fetch(`/api/inbox?${params.toString()}`);
      const data = (await res.json()) as {
        conversations?: ThreadRow[];
        next_offset?: number | null;
        total?: number;
      };
      if (res.ok && Array.isArray(data.conversations)) {
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...data.conversations!.filter((r) => !seen.has(r.id))];
        });
        setNextOffset(data.next_offset ?? null);
        if (typeof data.total === "number") setTotal(data.total);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  const remaining = useMemo(() => {
    if (nextOffset == null) return 0;
    return Math.max(0, total - rows.length);
  }, [nextOffset, total, rows.length]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <div className="shrink-0 space-y-3 border-b border-border px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Conversations</h2>
          <p className="text-xs tabular-nums text-muted-foreground">{total} in this view</p>
        </div>

        <label className="relative block">
          <span className="sr-only">Search conversations</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={localQ}
            onChange={(e) => setLocalQ(e.target.value)}
            placeholder="Search name, phone or message"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-[var(--inbox-focus)]"
          />
        </label>

        <nav
          aria-label="Conversation filters"
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="inline-flex min-w-full gap-0.5 rounded-md bg-muted p-0.5">
            {tabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <a
                  key={tab.key}
                  href={`/portal/inbox${buildQuery(searchParams, { filter: tab.key, c: undefined })}`}
                  aria-current={active ? "page" : undefined}
                  title={tab.title}
                  className={cn(
                    "inline-flex h-7 flex-1 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[calc(var(--radius)-6px)] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                  {tab.title !== tab.label ? <span className="sr-only"> ({tab.title})</span> : null}
                  <span
                    className={cn(
                      "tabular-nums",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                </a>
              );
            })}
          </div>
        </nav>
      </div>

      <div className="relative min-h-0 flex-1">
        <ul className={cn("h-full space-y-0.5 overflow-y-auto p-2", hasMore && "pb-16")}>
          {rows.map((conv) => {
            const active = conv.id === activeId;
            const inbox = conv.inbox_status || (conv.status === "human" ? "open" : conv.status);
            const unread = conv.unread_count > 0;
            const name = conv.customer_name || conv.wa_id;
            return (
              <li key={conv.id}>
                <a
                  href={`/portal/inbox${buildQuery(searchParams, { c: conv.id })}`}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "bg-brand-soft" : "hover:bg-muted",
                  )}
                >
                  {active ? (
                    <span
                      className="absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-primary"
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground group-hover:bg-card",
                    )}
                    aria-hidden
                  >
                    {initials(conv.customer_name, conv.wa_id)}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-3">
                      <span
                        className={cn(
                          "truncate text-sm text-foreground",
                          unread ? "font-semibold" : "font-medium",
                        )}
                      >
                        {name}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-[11px] tabular-nums",
                          unread ? "font-medium text-primary" : "text-muted-foreground",
                        )}
                        suppressHydrationWarning
                      >
                        {listStamp(conv.last_message_at)}
                      </span>
                    </span>

                    <span className="mt-0.5 flex items-center justify-between gap-3">
                      <span
                        className={cn(
                          "truncate text-[13px]",
                          unread ? "text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {conv.preview_body || "No messages yet"}
                      </span>
                      {unread ? (
                        <span
                          className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold tabular-nums text-primary-foreground"
                          aria-label={`${conv.unread_count} unread`}
                        >
                          {conv.unread_count}
                        </span>
                      ) : null}
                    </span>

                    <span className="mt-1.5 flex items-center gap-1.5 overflow-hidden">
                      <span
                        className={cn(
                          "inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[11px] font-medium capitalize",
                          statusTone(inbox),
                        )}
                      >
                        {inbox}
                      </span>
                      {conv.follow_up_required ? (
                        <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-sm bg-hot-soft px-1.5 text-[11px] font-medium text-hot">
                          <Flag className="h-3 w-3" fill="currentColor" aria-hidden />
                          Follow-up
                        </span>
                      ) : null}
                      <span className="inline-flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <UserRound className="h-3 w-3 shrink-0" aria-hidden />
                        <span className="truncate">{conv.assignee_name || "Unassigned"}</span>
                      </span>
                    </span>
                  </span>
                </a>
              </li>
            );
          })}
          {rows.length === 0 ? (
            <li className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-foreground">No conversations here</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another filter or clear the search.
              </p>
            </li>
          ) : null}
        </ul>

        {hasMore ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-card via-card to-transparent px-3 pb-3 pt-8">
            <button
              type="button"
              disabled={loadingMore}
              className="pointer-events-auto inline-flex h-8 w-full items-center justify-center rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-muted disabled:opacity-60"
              onClick={() => void loadMore()}
            >
              {loadingMore
                ? "Loading…"
                : `Load more${remaining ? ` (${remaining} remaining)` : ""}`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
