import { NextResponse } from "next/server";
import { estimateMessageCost } from "@/lib/communications/dispatch";
import { getWallet } from "@/lib/communications/wallet";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    channel?: string;
    body?: string;
    recipients?: number;
  } | null;
  const channel = String(body?.channel || "");
  if (!["sms", "email", "whatsapp"].includes(channel)) {
    return NextResponse.json({ error: "channel required" }, { status: 400 });
  }
  const estimate = await estimateMessageCost({
    channel,
    body: String(body?.body || ""),
    recipients: Number(body?.recipients || 0),
  });
  if (estimate.error) {
    return NextResponse.json({ error: estimate.error }, { status: 409 });
  }
  const wallet = await getWallet(ctx.account.id);
  return NextResponse.json({
    ...estimate,
    balancePaise: wallet.balancePaise,
    sufficient: wallet.balancePaise >= estimate.totalPaise,
    note: "SMS estimates use the current template length. The dispatcher charges the rendered message. Provider acceptance is not delivery.",
  });
}
