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
import { InboxClient } from "./inbox-client";
import { ThreadsPanel } from "./threads-panel";
import Link from "next/link";
import { MessageCircle } from "lucide-react";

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

  const [conversationsRaw, quickReplies, brochures, quotationsRaw] = await Promise.all([
    getConversations(account.id),
    getQuickReplies(account.id),
    getBrochures(account.id),
    getQuotations(account.id),
  ]);

  const assigneeIds = [
    ...new Set(conversationsRaw.map((row) => row.assigned_to_user_id).filter(Boolean) as string[]),
  ];
  const assignees =
    assigneeIds.length > 0
      ? await sql<{ id: string; name: string }>(
          `select id, name from portal_users where account_id=$1 and id = any($2::uuid[])`,
          [account.id, assigneeIds],
        )
      : [];
  const assigneeById = new Map(assignees.map((a) => [a.id, a.name]));
  const conversations = conversationsRaw.map((row) => ({
    ...row,
    assignee_name: row.assigned_to_user_id
      ? assigneeById.get(row.assigned_to_user_id) || null
      : null,
  }));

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

  const counts = {
    all: conversations.length,
    mine: conversations.filter((conv) => conv.assigned_to_user_id === user.id).length,
    unassigned: conversations.filter((conv) => !conv.assigned_to_user_id).length,
    unread: conversations.filter((conv) => conv.unread_count > 0).length,
  };

  const filtered = conversations.filter((conv) => {
    const inbox = conv.inbox_status || conv.status;
    if (filter === "unassigned" && conv.assigned_to_user_id) return false;
    if (filter === "mine" && conv.assigned_to_user_id !== user.id) return false;
    if (filter === "unread" && conv.unread_count <= 0) return false;
    if (filter === "follow_up" && !conv.follow_up_required) return false;
    if (status !== "all" && inbox !== status && conv.status !== status) return false;
    return matchesQuery([conv.customer_name, conv.wa_id, conv.status, conv.inbox_status], q);
  });

  const activeId =
    (c && filtered.some((conv) => conv.id === c) && c) || filtered[0]?.id;
  const messages = activeId
    ? await getConversationMessages(account.id, activeId)
    : [];
  const active = conversations.find((x) => x.id === activeId) || null;

  let propertyTitle: string | null = null;
  let propertyLocality: string | null = null;
  let leadName: string | null = active?.customer_name || null;
  let leadPhone: string | null = active?.wa_id || null;
  let leadSource: string | null = null;
  let budgetMin: number | null = null;
  let budgetMax: number | null = null;

  if (active?.property_context_id) {
    const listing = await sqlOne<{ title: string; locality: string | null }>(
      `select title, locality from listings where account_id=$1 and id=$2`,
      [account.id, active.property_context_id],
    );
    propertyTitle = listing?.title || null;
    propertyLocality = listing?.locality || null;
  }

  if (active?.lead_id) {
    await ensureSeeded();
    const lead = await sqlOne<{
      name: string;
      phone: string;
      source: string | null;
      budget_min: number | null;
      budget_max: number | null;
      listing_title: string | null;
      locality: string | null;
    }>(
      `select ld.name, ld.phone, ld.source, ld.budget_min, ld.budget_max,
              l.title as listing_title, l.locality
       from leads ld
       left join listings l on l.id = ld.listing_id and l.account_id = ld.account_id
       where ld.account_id=$1 and ld.id=$2`,
      [account.id, active.lead_id],
    );
    if (lead) {
      leadName = lead.name || leadName;
      leadPhone = lead.phone || leadPhone;
      leadSource = lead.source;
      budgetMin = lead.budget_min != null ? Number(lead.budget_min) : null;
      budgetMax = lead.budget_max != null ? Number(lead.budget_max) : null;
      if (!propertyTitle) propertyTitle = lead.listing_title || null;
      if (!propertyLocality) propertyLocality = lead.locality || null;
    }
  }

  const unreadTotal = conversations.reduce((n, conv) => n + (conv.unread_count || 0), 0);

  return (
    <div className="inbox-shell animate-rise -mx-4 -mb-6 -mt-2 flex h-[calc(100vh-4.5rem)] flex-col overflow-hidden md:-mx-6">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--muted)]/50 px-3 py-2 md:px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--inbox-accent-soft)] text-[var(--inbox-accent-ink)]">
            <MessageCircle className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[var(--foreground)]">WhatsApp Inbox</h1>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              {conversations.length} conversations · {unreadTotal} unread
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action="/portal/inbox" method="get" className="flex flex-wrap items-center gap-2">
            {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
            <select
              name="status"
              defaultValue={status}
              className="h-8 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="assigned">Assigned</option>
              <option value="resolved">Resolved</option>
            </select>
            <button
              type="submit"
              className="h-8 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-medium hover:bg-[var(--muted)]"
            >
              Refresh
            </button>
          </form>
          <Link
            href="/portal/whatsapp"
            className="text-xs text-[var(--primary)] underline-offset-2 hover:underline"
          >
            Cloud API setup
          </Link>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_1fr]">
        <aside className="min-h-0 border-b border-[var(--border)] lg:border-b-0 lg:border-r">
          <ThreadsPanel
            conversations={filtered}
            activeId={activeId}
            searchParams={sp}
            filter={filter}
            counts={counts}
          />
        </aside>

        <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--card)]">
          {activeId && active ? (
            <InboxClient
              conversationId={activeId}
              messages={messages}
              quickReplies={quickReplies}
              status={active.status || "bot"}
              inboxStatus={active.inbox_status}
              followUpRequired={active.follow_up_required}
              accountSlug={account.slug}
              brochures={brochureOptions}
              quotations={quotations}
              customerName={leadName || active.customer_name}
              waId={leadPhone || active.wa_id}
              propertyTitle={propertyTitle}
              propertyLocality={propertyLocality}
              assigneeName={active.assignee_name}
              leadSource={leadSource}
              budgetMin={budgetMin}
              budgetMax={budgetMax}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--muted-foreground)]">
              Select a conversation to reply.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
