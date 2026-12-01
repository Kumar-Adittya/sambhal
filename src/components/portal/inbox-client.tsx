"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

type Conv = {
  id: string;
  customer_name: string | null;
  wa_id: string;
  status: string;
  unread_count: number;
  property_title?: string | null;
  last_message_at: string | null;
  human_takeover_until: string | null;
};
type Msg = {
  id: string;
  conversation_id: string;
  direction: string;
  body: string;
  is_automated: boolean;
  created_at: string;
};
type QR = { id: string; title: string; body: string };

export function InboxClient({
  conversations,
  messages,
  quickReplies,
}: {
  conversations: Conv[];
  messages: Msg[];
  quickReplies: QR[];
}) {
  const [selected, setSelected] = useState(conversations[0]?.id || "");
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const filtered = conversations.filter(
    (c) =>
      !q ||
      (c.customer_name || "").toLowerCase().includes(q.toLowerCase()) ||
      c.wa_id.includes(q),
  );
  const thread = useMemo(
    () => messages.filter((m) => m.conversation_id === selected),
    [messages, selected],
  );
  const current = conversations.find((c) => c.id === selected);

  async function takeover() {
    start(async () => {
      await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: selected, action: "takeover" }),
      });
      router.refresh();
    });
  }

  async function release() {
    start(async () => {
      await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: selected, action: "release" }),
      });
      router.refresh();
    });
  }

  async function sendQuick(body: string) {
    start(async () => {
      await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: selected, action: "reply", body }),
      });
      router.refresh();
    });
  }

  return (
    <div className="grid min-h-[70vh] gap-4 lg:grid-cols-[280px_1fr]">
      <aside className="rounded-xl border border-[var(--border)] bg-card">
        <div className="border-b border-[var(--border)] p-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search conversations"
            className="h-9 w-full rounded-md border border-[var(--border)] px-3 text-sm"
          />
        </div>
        <div className="max-h-[65vh] overflow-y-auto">
          {filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelected(c.id)}
              className={`block w-full border-b border-[var(--border)] px-3 py-3 text-left ${selected === c.id ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--muted)]"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{c.customer_name || c.wa_id}</p>
                {c.unread_count > 0 && <Badge tone="hot">{c.unread_count}</Badge>}
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">{c.property_title || c.status}</p>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="p-4 text-sm text-[var(--muted-foreground)]">No conversations yet.</p>
          )}
        </div>
      </aside>
      <section className="flex flex-col rounded-xl border border-[var(--border)] bg-card">
        {current ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] p-4">
              <div>
                <p className="font-semibold">{current.customer_name || current.wa_id}</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Status: {current.status}
                  {current.human_takeover_until
                    ? ` · takeover until ${formatDateTime(current.human_takeover_until)}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button disabled={pending} onClick={takeover}>
                  Human takeover
                </Button>
                <Button disabled={pending} variant="secondary" onClick={release}>
                  Release to bot
                </Button>
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {thread.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                    m.direction === "outbound"
                      ? "ml-auto bg-[var(--brand-soft)]"
                      : "bg-[var(--muted)]"
                  }`}
                >
                  <p>{m.body}</p>
                  <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                    {formatDateTime(m.created_at)}
                    {m.is_automated ? " · auto" : ""}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-[var(--border)] p-3">
              {quickReplies.map((qr) => (
                <Button key={qr.id} size="sm" variant="outline" disabled={pending} onClick={() => sendQuick(qr.body)}>
                  {qr.title}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <p className="p-8 text-sm text-[var(--muted-foreground)]">Select a conversation</p>
        )}
      </section>
    </div>
  );
}
