import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { searchBrochures } from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);

  const result = await searchBrochures(account.id, {
    q: url.searchParams.get("q") || undefined,
    propertyType: url.searchParams.get("property_type") || undefined,
    location: url.searchParams.get("location") || undefined,
    projectId: url.searchParams.get("project_id") || undefined,
    bhk: url.searchParams.get("bhk") || undefined,
    priceMin: url.searchParams.get("price_min")
      ? Number(url.searchParams.get("price_min"))
      : null,
    priceMax: url.searchParams.get("price_max")
      ? Number(url.searchParams.get("price_max"))
      : null,
    availability: url.searchParams.get("availability") || undefined,
    limit: Number(url.searchParams.get("limit") || 20),
    offset: Number(url.searchParams.get("offset") || 0),
  });

  return NextResponse.json({
    brochures: result.rows,
    total: result.total,
    next_offset: result.nextOffset,
    limit: result.limit,
    offset: result.offset,
  });
}
