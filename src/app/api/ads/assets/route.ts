import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  discoverMetaAssets,
  listStoredAssets,
  selectMetaAssets,
} from "@/lib/ads/discover";
import { getMetaConnection } from "@/lib/ads/meta";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const assets = await listStoredAssets(ctx.account.id);
  const connection = await getMetaConnection(ctx.account.id);
  return NextResponse.json({
    connection,
    assets,
    note: "Assets are discovered via official Graph APIs after live OAuth. Demo mode does not fabricate assets.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(request, "dealer_api", `meta-assets:${clientIp(request)}`);
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;

  const gate = await requireFeature(account.id, "ad_manager");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "refresh");

  if (action === "refresh") {
    const result = await discoverMetaAssets(account.id);
    revalidatePath("/portal/ads");
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  }

  if (action === "select") {
    const result = await selectMetaAssets(account.id, {
      pageIds: Array.isArray(body.page_ids) ? body.page_ids.map(String) : [],
      adAccountIds: Array.isArray(body.ad_account_ids)
        ? body.ad_account_ids.map(String)
        : [],
      instagramIds: Array.isArray(body.instagram_ids)
        ? body.instagram_ids.map(String)
        : [],
      actorUserId: user.id,
    });
    revalidatePath("/portal/ads");
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
