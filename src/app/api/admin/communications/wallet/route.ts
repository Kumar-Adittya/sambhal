import { NextResponse } from "next/server";
import { inrToPaise } from "@/lib/communications/money";
import { adjustWallet, getWallet } from "@/lib/communications/wallet";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    account_slug?: string;
    amount_inr?: number | string;
    reason?: string;
    idempotency_key?: string;
  } | null;
  const slug = String(body?.account_slug || "").trim();
  const reason = String(body?.reason || "").trim();
  if (!slug || !reason) {
    return NextResponse.json({ error: "account_slug and reason required" }, { status: 400 });
  }
  const account = await sqlOne<{ id: string }>(`select id from accounts where slug = $1`, [slug]);
  if (!account) return NextResponse.json({ error: "account_not_found" }, { status: 404 });
  let amountPaise: number;
  try {
    amountPaise = inrToPaise(body?.amount_inr);
  } catch {
    return NextResponse.json({ error: "amount_inr required" }, { status: 400 });
  }
  const idempotencyKey = String(body?.idempotency_key || "")
    .trim()
    .slice(0, 120) || `admin:${ctx.user.id}:${slug}:${amountPaise}:${reason}`;
  const result = await adjustWallet({
    accountId: account.id,
    amountPaise,
    idempotencyKey,
    reason,
    actorUserId: ctx.user.id,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error, balancePaise: result.balancePaise }, { status: 409 });
  }
  return NextResponse.json({ wallet: await getWallet(account.id), adjustment: result });
}
