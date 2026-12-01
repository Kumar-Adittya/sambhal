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
import { ensureSeeded, sqlOne } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { InboxClient } from "./inbox-client";
import Link from "next/link";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const c = spGet(sp, "c");
  const q = spGet(sp, "q");
  const filter = spGet(sp, "filter", "all");
  const status = spGet(sp, "status", "all");
  const { page, pageSize } = parsePage(sp, 8);
  const { account, user } = await getDealerContext();
  const [conversations, quickReplies] = await Promise.all([
    getConversations(account.id),
    getQuickReplies(account.id),
  ]);

  const filtered = conversations.filter((conv) => {
    const inbox = conv.inbox_status || conv.status;
    if (filter === "unassigned" && conv.assigned_to_user_id) return false;
    if (filter === "mine" && conv.assigned_to_user_id !== user.id) return false;
    if (filter === "unread" && conv.unread_count <= 0) return false;
    if (filter === "follow_up" && !conv.follow_up_required) return false;
    if (status !== "all" && inbox !== status && conv.status !== status) return false;
    return matchesQuery(
      [conv.customer_name, conv.wa_id, conv.status, conv.inbox_status, ...(conv.labels || [])],
      q,
    );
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

  let propertyTitle: string | null = null;
  if (active?.property_context_id) {
    const listing = await sqlOne<{ title: string }>(
      `select title from listings where account_id=$1 and id=$2`,
      [account.id, active.property_context_id],
    );
    propertyTitle = listing?.title || null;
  }
  if (!propertyTitle && active?.lead_id) {
    await ensureSeeded();
    const leadListing = await sqlOne<{ title: string }>(
      `select l.title from leads ld
       join listings l on l.id = ld.listing_id and l.account_id = ld.account_id
       where ld.account_id=$1 and ld.id=$2`,
      [account.id, active.lead_id],
    );
    propertyTitle = leadListing?.title || null;
  }

  const unreadTotal = conversations.reduce((n, c) => n + (c.unread_count || 0), 0);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp inbox</h1>
          <p className="text-[var(--muted-foreground)]">
            Real-time threads (8s refresh), delivery status, notes, and labels.{" "}
            {filtered.length} matching · {unreadTotal} unread.
          </p>
        </div>
        <Link
          href="/portal/whatsapp"
          className="text-sm text-[var(--primary)] underline-offset-2 hover:underline"
        >
          WhatsApp Cloud API setup
        </Link>
      </div>

      <ListFilters
        action="/portal/inbox"
        searchParams={sp}
        searchPlaceholder="Search name, WhatsApp id, labels, status"
        filters={[
          {
            name: "filter",
            label: "View",
            options: [
              { value: "all", label: "All conversations" },
              { value: "unassigned", label: "Unassigned" },
              { value: "mine", label: "My conversations" },
              { value: "unread", label: "Unread" },
              { value: "follow_up", label: "Follow-up required" },
            ],
          },
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "open", label: "Open" },
              { value: "pending", label: "Pending" },
              { value: "assigned", label: "Assigned" },
              { value: "resolved", label: "Resolved" },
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
                  {active?.inbox_status || active?.status}
                  {propertyTitle ? ` · ${propertyTitle}` : ""}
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
                  inboxStatus={active?.inbox_status}
                  labels={active?.labels}
                  followUpRequired={active?.follow_up_required}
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
