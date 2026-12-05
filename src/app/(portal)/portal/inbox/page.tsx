import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters } from "@/components/portal/list-toolbar";
import { matchesQuery, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import {
  getBrochures,
  getConversationMessages,
  getConversations,
  getQuickReplies,
  getQuotations,
} from "@/lib/queries";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureInboxDemoData } from "@/lib/inbox-demo";
import { formatDateTime } from "@/lib/utils";
import { InboxClient } from "./inbox-client";
import { ThreadsPanel } from "./threads-panel";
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
  const { account, user } = await getDealerContext();

  await ensureInboxDemoData(account.id);

  const [conversations, quickReplies, brochures, quotationsRaw] = await Promise.all([
    getConversations(account.id),
    getQuickReplies(account.id),
    getBrochures(account.id),
    getQuotations(account.id),
  ]);

  const listingIds = [
    ...new Set(
      [
        ...quotationsRaw.map((row) => row.listing_id),
        ...brochures.map((b) => b.listing_id),
      ].filter(Boolean) as string[],
    ),
  ];
  const listingMeta =
    listingIds.length > 0
      ? await sql<{
          id: string;
          title: string;
          locality: string | null;
          city: string | null;
          property_type: string | null;
          area: number | null;
          price: number | null;
        }>(
          `select id, title, locality, city, property_type, area, price
           from listings where account_id=$1 and id = any($2::uuid[])`,
          [account.id, listingIds],
        )
      : [];
  const metaById = new Map(listingMeta.map((l) => [l.id, l]));
  const brochureOptions = brochures.map((b) => {
    const meta = b.listing_id ? metaById.get(b.listing_id) : undefined;
    return {
      id: b.id,
      public_token: b.public_token,
      listing_title: b.listing_title || meta?.title || null,
      locality: meta?.locality ?? null,
      city: meta?.city ?? null,
      property_type: meta?.property_type ?? null,
      area: meta?.area ?? null,
      price: meta?.price ?? null,
      generated_at: b.generated_at ?? null,
    };
  });
  const quotations = quotationsRaw.slice(0, 30).map((row) => {
    const meta = row.listing_id ? metaById.get(row.listing_id) : undefined;
    return {
      id: row.id,
      quotation_number: row.quotation_number,
      total: row.total,
      listing_title: meta?.title || null,
      locality: meta?.locality ?? null,
      status: row.status,
      created_at: row.created_at,
    };
  });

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

  const activeId =
    (c && filtered.some((conv) => conv.id === c) && c) || filtered[0]?.id;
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

  const unreadTotal = conversations.reduce((n, conv) => n + (conv.unread_count || 0), 0);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp inbox</h1>
          <p className="text-[var(--muted-foreground)]">
            Real-time threads (8s refresh), delivery status, and notes.{" "}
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
        searchPlaceholder="Search name, WhatsApp id, status"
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
            <CardContent className="space-y-0 p-2 pt-0">
              <ThreadsPanel
                conversations={filtered}
                activeId={activeId}
                searchParams={sp}
              />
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
                  followUpRequired={active?.follow_up_required}
                  accountSlug={account.slug}
                  brochures={brochureOptions}
                  quotations={quotations}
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
