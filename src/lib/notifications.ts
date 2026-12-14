import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export type PortalNotification = {
  id: string;
  account_id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  meta: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

let ready: Promise<void> | null = null;

/** Idempotent DDL so demos / PGlite pick up notifications without a migrate step. */
export async function ensureNotificationsSchema() {
  if (!ready) {
    ready = (async () => {
      await sql(`
        create table if not exists portal_notifications (
          id uuid primary key default gen_random_uuid(),
          account_id uuid not null references accounts(id) on delete cascade,
          user_id uuid not null references portal_users(id) on delete cascade,
          kind text not null,
          title text not null,
          body text,
          href text,
          meta jsonb not null default '{}'::jsonb,
          read_at timestamptz,
          created_at timestamptz not null default now()
        )
      `);
      await sql(`
        create index if not exists portal_notifications_user_unread_idx
          on portal_notifications (user_id, created_at desc)
          where read_at is null
      `).catch(() => undefined);
      await sql(`
        create index if not exists portal_notifications_user_idx
          on portal_notifications (user_id, created_at desc)
      `).catch(() => undefined);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
}

export async function createNotification(input: {
  accountId: string;
  userId: string;
  kind: string;
  title: string;
  body?: string | null;
  href?: string | null;
  meta?: Record<string, unknown>;
}) {
  await ensureSeeded();
  await ensureNotificationsSchema();
  if (!input.userId) return null;
  return sqlOne<PortalNotification>(
    `insert into portal_notifications
       (account_id, user_id, kind, title, body, href, meta)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)
     returning *`,
    [
      input.accountId,
      input.userId,
      input.kind,
      input.title,
      input.body ?? null,
      input.href ?? null,
      JSON.stringify(input.meta || {}),
    ],
  );
}

export async function listNotifications(input: {
  accountId: string;
  userId: string;
  limit?: number;
}) {
  await ensureSeeded();
  await ensureNotificationsSchema();
  const limit = Math.min(Math.max(input.limit ?? 30, 1), 50);
  return sql<PortalNotification>(
    `select id, account_id, user_id, kind, title, body, href, meta, read_at, created_at
     from portal_notifications
     where account_id=$1 and user_id=$2
     order by created_at desc
     limit $3`,
    [input.accountId, input.userId, limit],
  );
}

export async function unreadNotificationCount(accountId: string, userId: string) {
  await ensureSeeded();
  await ensureNotificationsSchema();
  const row = await sqlOne<{ n: number }>(
    `select count(*)::int as n from portal_notifications
     where account_id=$1 and user_id=$2 and read_at is null`,
    [accountId, userId],
  );
  return row?.n ?? 0;
}

export async function markNotificationsRead(input: {
  accountId: string;
  userId: string;
  ids?: string[] | null;
  all?: boolean;
}) {
  await ensureSeeded();
  await ensureNotificationsSchema();
  if (input.all) {
    await sql(
      `update portal_notifications set read_at=now()
       where account_id=$1 and user_id=$2 and read_at is null`,
      [input.accountId, input.userId],
    );
    return { ok: true as const };
  }
  const ids = (input.ids || []).filter(Boolean);
  if (!ids.length) return { ok: true as const };
  await sql(
    `update portal_notifications set read_at=now()
     where account_id=$1 and user_id=$2 and id = any($3::uuid[]) and read_at is null`,
    [input.accountId, input.userId, ids],
  );
  return { ok: true as const };
}

export async function notifyChatAssigned(input: {
  accountId: string;
  userId: string;
  conversationId: string;
  leadId?: string | null;
  detail?: string | null;
}) {
  return createNotification({
    accountId: input.accountId,
    userId: input.userId,
    kind: "chat_assigned",
    title: "WhatsApp chat assigned to you",
    body: input.detail || "A customer conversation is waiting in Inbox.",
    href: `/portal/inbox?c=${encodeURIComponent(input.conversationId)}`,
    meta: {
      conversation_id: input.conversationId,
      lead_id: input.leadId ?? null,
    },
  });
}

export async function notifyLeadAssigned(input: {
  accountId: string;
  userId: string;
  leadId: string;
  leadName?: string | null;
}) {
  const name = (input.leadName || "a lead").trim();
  return createNotification({
    accountId: input.accountId,
    userId: input.userId,
    kind: "lead_assigned",
    title: "Lead assigned to you",
    body: `${name} is now on your list.`,
    href: `/portal/leads/${input.leadId}`,
    meta: { lead_id: input.leadId },
  });
}
