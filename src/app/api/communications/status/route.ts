import { NextResponse } from "next/server";
import { getCommunicationOverview } from "@/lib/communications/overview";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  return NextResponse.json(await getCommunicationOverview(ctx.account.id));
}
