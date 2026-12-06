import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getVoiceAnalytics, voiceAnalyticsToCsv } from "@/lib/voice/analytics";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const result = await getVoiceAnalytics(ctx.account.id, {
    campaignId: url.searchParams.get("campaign_id"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  if (!result.allowed) {
    return NextResponse.json({ error: result.reason }, { status: 403 });
  }
  if (url.searchParams.get("format") === "csv") {
    const rows = (result.byDay || []).map((d) => ({ ...d }));
    return new NextResponse(voiceAnalyticsToCsv(rows), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": 'attachment; filename="call-analytics.csv"',
      },
    });
  }
  return NextResponse.json(result);
}
