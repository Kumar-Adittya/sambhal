import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { searchQuotations } from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);

  const result = await searchQuotations(account.id, {
    q: url.searchParams.get("q") || undefined,
    status: url.searchParams.get("status") || undefined,
    dateFrom: url.searchParams.get("date_from") || undefined,
    dateTo: url.searchParams.get("date_to") || undefined,
    amountMin: url.searchParams.get("amount_min")
      ? Number(url.searchParams.get("amount_min"))
      : null,
    amountMax: url.searchParams.get("amount_max")
      ? Number(url.searchParams.get("amount_max"))
      : null,
    limit: Number(url.searchParams.get("limit") || 20),
    offset: Number(url.searchParams.get("offset") || 0),
  });

  return NextResponse.json({
    quotations: result.rows,
    total: result.total,
    next_offset: result.nextOffset,
    limit: result.limit,
    offset: result.offset,
  });
}
