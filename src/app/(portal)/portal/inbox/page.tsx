import { buildQuery, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureInboxDemoData } from "@/lib/inbox-demo";
import {
  getConversationMessagesPage,
  listInboxTemplates,
  searchBrochures,
  searchConversations,
  searchQuotations,
} from "@/lib/inbox/queries";
import { InboxClient } from "./inbox-client";
import { ThreadsPanel } from "./threads-panel";
import Link from "next/link";
import { MessageCircle, RefreshCw, Settings2 } from "lucide-react";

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

  // Demo seed only for demo tenants — never invent production inbox threads.
  if (account.is_demo) {
    await ensureInboxDemoData(account.id);
  }

  const [conversationPage, templates, brochurePage, quotationPage] = await Promise.all([
    searchConversations(account.id, {
      q,
      filter,
      status,
      userId: user.id,
      limit: 40,
      offset: 0,
    }),
    listInboxTemplates(account.id),
    searchBrochures(account.id, { limit: 20, offset: 0 }),
    searchQuotations(account.id, { limit: 20, offset: 0 }),
  ]);

  const assigneeIds = [
    ...new Set(
      conversationPage.rows.map((row) => row.assigned_to_user_id).filter(Boolean) as string[],
    ),
  ];
  const assignees =
    assigneeIds.length > 0
      ? await sql<{ id: string; name: string }>(
          `select id, name from portal_users where account_id=$1 and id = any($2::uuid[])`,
          [account.id, assigneeIds],
        )
      : [];
  const assigneeById = new Map(assignees.map((a) => [a.id, a.name]));
  const conversations = conversationPage.rows.map((row) => ({
    ...row,
    assignee_name: row.assigned_to_user_id
      ? assigneeById.get(row.assigned_to_user_id) || null
      : null,
  }));

  const brochureOptions = brochurePage.rows.map((b) => ({
    id: b.id,
    public_token: b.public_token,
    listing_title: b.listing_title,
    locality: b.locality,
    city: b.city,
    property_type: b.property_type,
    area: b.area != null ? Number(b.area) : null,
    price: b.price != null ? Number(b.price) : null,
    generated_at: b.generated_at,
    bhk: b.bhk != null ? Number(b.bhk) : null,
    availability: b.availability,
    project_name: b.project_name,
    brand_name: b.brand_name,
    property_code: b.property_code,
  }));

  const quotations = quotationPage.rows.map((row) => ({
    id: row.id,
    quotation_number: row.quotation_number,
    total: Number(row.total),
    listing_title: row.listing_title,
    locality: row.locality,
    status: row.status,
    created_at: row.created_at,
    customer_name: row.customer_name,
    project_name: row.project_name,
    view_token: row.view_token,
    pdf_url: row.pdf_url,
  }));

  const quickReplies = templates.map((t) => ({
    id: t.id,
    title: t.title,
    body: t.body,
    category: t.category || undefined,
    source: t.source,
    status: t.status,
    language: "language" in t ? (t.language as string | null) : null,
    variables: "variables" in t ? t.variables : undefined,
    inbox_sendable: "inbox_sendable" in t ? Boolean(t.inbox_sendable) : true,
    inbox_send_error:
      "inbox_send_error" in t ? ((t.inbox_send_error as string | null) ?? null) : null,
    template_kind: "template_kind" in t ? String(t.template_kind || "") : null,
  }));

  const activeId =
    (c && conversations.some((conv) => conv.id === c) && c) ||
    (c
      ? (
          await sqlOne<{ id: string }>(
            `select id from conversations where account_id=$1 and id=$2`,
            [account.id, c],
          )
        )?.id
      : null) ||
    conversations[0]?.id;

  let active =
    conversations.find((x) => x.id === activeId) ||
    (activeId
      ? await sqlOne<{
          id: string;
          wa_id: string;
          customer_name: string | null;
          status: string;
          inbox_status: string | null;
          unread_count: number;
          follow_up_required: boolean;
          assigned_to_user_id: string | null;
          lead_id: string | null;
          property_context_id: string | null;
          labels: string[] | null;
          last_message_at: string | null;
        }>(
          `select id, wa_id, customer_name, status, inbox_status, unread_count, follow_up_required,
                  assigned_to_user_id, lead_id, property_context_id, labels, last_message_at
           from conversations where account_id=$1 and id=$2`,
          [account.id, activeId],
        )
      : null);

  if (active && !("assignee_name" in active)) {
    let assignee_name: string | null = null;
    if (active.assigned_to_user_id) {
      const a = await sqlOne<{ name: string }>(
        `select name from portal_users where account_id=$1 and id=$2`,
        [account.id, active.assigned_to_user_id],
      );
      assignee_name = a?.name || null;
    }
    active = { ...active, assignee_name } as typeof conversations[number];
  }

  const messagePage = activeId
    ? await getConversationMessagesPage(account.id, activeId, { limit: 50 })
    : { messages: [], hasMore: false, nextBefore: null };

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
      mobile: string;
      source: string | null;
      budget_min: number | null;
      budget_max: number | null;
      listing_title: string | null;
      locality: string | null;
    }>(
      `select ld.name, ld.mobile, ld.source, ld.budget_min, ld.budget_max,
              l.title as listing_title, l.locality
       from leads ld
       left join listings l on l.id = ld.listing_id and l.account_id = ld.account_id
       where ld.account_id=$1 and ld.id=$2`,
      [account.id, active.lead_id],
    );
    if (lead) {
      leadName = lead.name || leadName;
      leadPhone = lead.mobile || leadPhone;
      leadSource = lead.source;
      budgetMin = lead.budget_min != null ? Number(lead.budget_min) : null;
      budgetMax = lead.budget_max != null ? Number(lead.budget_max) : null;
      if (!propertyTitle) propertyTitle = lead.listing_title || null;
      if (!propertyLocality) propertyLocality = lead.locality || null;
    }
  }

  const agents = await sql<{ id: string; name: string }>(
    `select id, name from portal_users where account_id=$1 and active=true order by name`,
    [account.id],
  );

  return (
    <div className="inbox-shell animate-rise -mx-4 -mb-6 -mt-2 flex h-[calc(100vh-4.5rem)] flex-col overflow-hidden bg-card md:-mx-6">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-soft-foreground">
            <MessageCircle className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold leading-5 text-foreground">WhatsApp Inbox</h1>
            <p className="text-xs leading-4 tabular-nums text-muted-foreground">
              {conversationPage.counts.all} conversations · {conversationPage.counts.unread} unread
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <form action="/portal/inbox" method="get" className="flex items-center gap-2">
            {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
            {q ? <input type="hidden" name="q" value={q} /> : null}
            <select
              name="status"
              defaultValue={status}
              aria-label="Filter by status"
              className="h-8 rounded-md border border-input bg-card pl-2.5 pr-7 text-[13px] text-foreground shadow-xs outline-none focus:border-primary focus:ring-2 focus:ring-[var(--inbox-focus)]"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="assigned">Assigned</option>
              <option value="resolved">Resolved</option>
            </select>
            <button
              type="submit"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[13px] font-medium text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              Refresh
            </button>
          </form>
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden />
          <Link
            href="/portal/whatsapp"
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">Cloud API setup</span>
            <span className="sr-only sm:hidden">Cloud API setup</span>
          </Link>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Below lg: list first; opening a conversation shows the chat with a back link. */}
        <aside
          className={`min-h-0 border-border lg:block lg:border-r ${c ? "hidden" : "block"}`}
        >
          <ThreadsPanel
            conversations={conversations}
            activeId={activeId || undefined}
            searchParams={sp}
            filter={filter}
            status={status}
            initialQ={q}
            counts={conversationPage.counts}
            nextOffset={conversationPage.nextOffset}
            total={conversationPage.total}
          />
        </aside>

        <section
          className={`h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--inbox-canvas)] lg:flex ${c ? "flex" : "hidden"}`}
        >
          {activeId && active ? (
            <InboxClient
              conversationId={activeId}
              messages={messagePage.messages}
              messagesHasMore={messagePage.hasMore}
              messagesNextBefore={messagePage.nextBefore}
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
              assigneeName={
                "assignee_name" in active
                  ? (active as { assignee_name?: string | null }).assignee_name || null
                  : null
              }
              assignedToUserId={active.assigned_to_user_id}
              leadId={active.lead_id}
              leadSource={leadSource}
              budgetMin={budgetMin}
              budgetMax={budgetMax}
              agents={agents}
              mobileBackHref={`/portal/inbox${buildQuery(sp, { c: undefined })}`}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <MessageCircle className="h-5 w-5" aria-hidden />
              </span>
              <p className="text-sm font-medium text-foreground">No conversation selected</p>
              <p className="text-xs text-muted-foreground">Select a conversation to reply.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
