import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import {
  listNotifications,
  markNotificationsRead,
  unreadNotificationCount,
} from "@/lib/notifications";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const [items, unread] = await Promise.all([
    listNotifications({ accountId: account.id, userId: user.id, limit: 30 }),
    unreadNotificationCount(account.id, user.id),
  ]);
  return NextResponse.json({ items, unread });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const body = (await request.json().catch(() => ({}))) as {
    ids?: string[];
    all?: boolean;
  };
  await markNotificationsRead({
    accountId: account.id,
    userId: user.id,
    ids: body.ids,
    all: Boolean(body.all),
  });
  const unread = await unreadNotificationCount(account.id, user.id);
  return NextResponse.json({ ok: true, unread });
}
