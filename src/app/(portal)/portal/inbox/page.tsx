import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet, buildQuery } from "@/lib/list-query";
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
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const c = spGet(sp, "c");
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const { page, pageSize } = parsePage(sp, 8);
  const { account } = await getDealerContext();
  const [conversations, quickReplies] = await Promise.all([
    getConversations(account.id),
    getQuickReplies(account.id),
  ]);

  const filtered = conversations.filter((conv) => {
    if (status !== "all" && conv.status !== status) return false;
    return matchesQuery([conv.customer_name, conv.wa_id, conv.status], q);
  });
  const pageData = paginate(filtered, page, pageSize);

  const activeId =
    (c && filtered.some((conv) => conv.id === c) && c) ||
    pageData.rows[0]?.id ||
    filtered[0]?.id;
  const messages = activeId
    ? await getConversationMessages(account.id, activeId)
    : [];
  const active = conversations.find((x) => x.id === activeId) || null;
  const statuses = Array.from(new Set(conversations.map((conv) => conv.status))).sort();

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp inbox</h1>
        <p className="text-[var(--muted-foreground)]">
          Reply manually or pause the bot for human takeover. {filtered.length} matching threads.
        </p>
      </div>

      <ListFilters
        action="/portal/inbox"
        searchParams={sp}
        searchPlaceholder="Search name, WhatsApp id, status"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              ...statuses.map((s) => ({ value: s, label: s })),
            ],
          },
        ]}
      />

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[var(--muted-foreground)]">
            No conversations match these filters.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Threads</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-2 pt-0">
              <div className="space-y-1">
                {pageData.rows.map((conv) => (
                  <a
                    key={conv.id}
                    href={`/portal/inbox${buildQuery(sp, { c: conv.id, page })}`}
                    className={`block rounded-lg px-3 py-2 text-sm ${
                      conv.id === activeId
                        ? "bg-[var(--brand-soft)] text-[var(--primary)]"
                        : "hover:bg-[var(--muted)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-medium">
                        {conv.customer_name || conv.wa_id}
                      </p>
                      {conv.unread_count > 0 && (
                        <Badge tone="hot">{conv.unread_count}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {conv.status} · {formatDateTime(conv.last_message_at)}
                    </p>
                  </a>
                ))}
              </div>
              <div className="px-2 pb-2">
                <ListPagination
                  pathname="/portal/inbox"
                  searchParams={sp}
                  page={pageData.page}
                  totalPages={pageData.totalPages}
                  total={pageData.total}
                  from={pageData.from}
                  to={pageData.to}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>{active?.customer_name || active?.wa_id || "Conversation"}</CardTitle>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {active?.status}
                  {active?.human_takeover_until
                    ? ` · takeover until ${formatDateTime(active.human_takeover_until)}`
                    : ""}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {activeId ? (
                <InboxClient
                  conversationId={activeId}
                  messages={messages}
                  quickReplies={quickReplies}
                  status={active?.status || "bot"}
                />
              ) : (
                <p className="text-sm text-[var(--muted-foreground)]">Select a thread.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
