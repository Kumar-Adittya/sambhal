import { NextResponse } from "next/server";
import { campaignReportCsv } from "@/lib/communications/reports";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaign_id") || undefined;
  const csv = await campaignReportCsv(ctx.account.id, campaignId);
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=campaign-messages.csv",
    },
  });
}
