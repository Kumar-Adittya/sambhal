import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import {
  getConversationMessages,
  getConversations,
  getQuickReplies,
} from "@/lib/queries";
import { formatDateTime } from "@/lib/utils";
import { InboxClient } from "./inbox-client";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  const { account } = await getDealerContext();
  const [conversations, quickReplies] = await Promise.all([
    getConversations(account.id),
    getQuickReplies(account.id),
  ]);
  const activeId = c || conversations[0]?.id;
  const messages = activeId
    ? await getConversationMessages(account.id, activeId)
    : [];
  const active = conversations.find((x) => x.id === activeId) || null;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">WhatsApp inbox</h1>
        <p className="text-[var(--muted)]">
          Reply manually or pause the bot for human takeover.
        </p>
      </div>

      {conversations.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[var(--muted)]">
            No conversations yet. Demo seed creates sample threads when WhatsApp is connected.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Threads</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 p-2 pt-0">
              {conversations.map((conv) => (
                <a
                  key={conv.id}
                  href={`/portal/inbox?c=${conv.id}`}
                  className={`block rounded-lg px-3 py-2 text-sm ${
                    conv.id === activeId
                      ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium truncate">{conv.customer_name || conv.wa_id}</p>
                    {conv.unread_count > 0 && <Badge tone="hot">{conv.unread_count}</Badge>}
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    {conv.status} · {formatDateTime(conv.last_message_at)}
                  </p>
                </a>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>{active?.customer_name || active?.wa_id || "Conversation"}</CardTitle>
                <p className="text-xs text-[var(--muted)]">
                  {active?.status}
                  {active?.human_takeover_until
                    ? ` · takeover until ${formatDateTime(active.human_takeover_until)}`
                    : ""}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <InboxClient
                conversationId={activeId!}
                messages={messages}
                quickReplies={quickReplies}
                status={active?.status || "bot"}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
