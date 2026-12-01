import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  buildDistributionExport,
  listPortalListings,
  listPortalSyncLogs,
  parsePortalCodes,
  previewDistribution,
  submitDistribution,
} from "@/lib/integrations/portals/service";
import { getListings } from "@/lib/queries";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || undefined;
  const status = url.searchParams.get("status") || undefined;
  const portal = url.searchParams.get("portal") || undefined;
  const page = Number(url.searchParams.get("page") || 1);
  const [listings, history, syncLogs] = await Promise.all([
    getListings(account.id),
    listPortalListings(account.id, {
      q,
      status,
      portalCode: portal && portal !== "all" ? (portal as never) : "all",
      page,
      pageSize: 20,
    }),
    listPortalSyncLogs(account.id, 30),
  ]);
  return NextResponse.json({
    listings,
    portal_listings: history.rows,
    history,
    sync_logs: syncLogs,
  });
}

export async function POST(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "preview");
  const listingId = String(body.listing_id || "");
  const portalCodes = parsePortalCodes(body.portal_codes);

  if (!listingId) {
    return NextResponse.json({ error: "listing_id required" }, { status: 400 });
  }
  if (portalCodes.length === 0) {
    return NextResponse.json({ error: "select at least one portal" }, { status: 400 });
  }

  if (action === "preview") {
    const preview = await previewDistribution({
      accountId: account.id,
      listingId,
      portalCodes,
    });
    if ("error" in preview) {
      return NextResponse.json({ error: preview.error }, { status: 404 });
    }
    return NextResponse.json(preview);
  }

  if (action === "export") {
    const exported = await buildDistributionExport({
      accountId: account.id,
      listingId,
      portalCodes,
    });
    if ("error" in exported) {
      return NextResponse.json({ error: exported.error }, { status: 404 });
    }
    return NextResponse.json(exported);
  }

  if (!["publish", "update", "delist", "retry"].includes(action)) {
    return NextResponse.json({ error: "invalid action" }, { status: 400 });
  }

  const result = await submitDistribution({
    accountId: account.id,
    listingId,
    portalCodes,
    action: action as "publish" | "update" | "delist" | "retry",
    actorUserId: user.id,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  revalidatePath("/portal/distribution");
  revalidatePath("/portal/integrations");
  revalidatePath("/portal/properties");
  return NextResponse.json(result);
}
