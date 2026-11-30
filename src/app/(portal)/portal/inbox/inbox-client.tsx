"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

type Message = {
  id: string;
  direction: string;
  body: string;
  is_automated: boolean;
  created_at: string;
};

export function InboxClient({
  conversationId,
  messages,
  quickReplies,
  status,
}: {
  conversationId: string;
  messages: Message[];
  quickReplies: { id: string; title: string; body: string }[];
  status: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);

  async function act(action: "takeover" | "release" | "reply", body?: string) {
    setPending(true);
    try {
      await fetch("/api/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversationId, action, body }),
      });
      setText("");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {status !== "human" ? (
          <Button size="sm" disabled={pending} onClick={() => act("takeover")}>
            Take over
          </Button>
        ) : (
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => act("release")}>
            Release to bot
          </Button>
        )}
      </div>

      <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--muted-foreground)]">No messages in this thread.</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
              m.direction === "outbound"
                ? "ml-auto bg-[var(--primary)] text-white"
                : "bg-white border border-[var(--border)]"
            }`}
          >
            <p>{m.body}</p>
            <p
              className={`mt-1 text-[10px] ${
                m.direction === "outbound" ? "text-white/70" : "text-[var(--muted-foreground)]"
              }`}
            >
              {formatDateTime(m.created_at)}
              {m.is_automated ? " · bot" : ""}
            </p>
          </div>
        ))}
      </div>

      {quickReplies.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quickReplies.map((q) => (
            <button
              key={q.id}
              type="button"
              className="rounded-md border border-[var(--border)] bg-white px-2 py-1 text-xs hover:bg-[var(--muted)]"
              onClick={() => setText(q.body)}
            >
              {q.title}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="Type a reply…"
          className="flex-1 rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm"
        />
        <Button
          disabled={pending || !text.trim()}
          onClick={() => act("reply", text.trim())}
          className="sm:self-end"
        >
          Send
        </Button>
      </div>
    </div>
  );
}
