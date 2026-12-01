import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  subscribePageToLeadgen,
  unsubscribePageFromLeadgen,
} from "@/lib/ads/webhooks-subscribe";
import { listStoredAssets } from "@/lib/ads/discover";

export const runtime = "nodejs";

/**
 * Manage Page subscribed_apps for leadgen.
 * Does not claim subscribed until Meta confirms.
 */
export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const assets = await listStoredAssets(ctx.account.id);
  const pages = assets.filter((a) => a.asset_type === "page");
  return NextResponse.json({
    pages: pages.map((p) => ({
      id: p.external_id,
      name: p.name,
      selected: p.selected,
      webhook_status: p.webhook_status,
      webhook_error: p.webhook_error,
      last_verified_at: p.last_verified_at,
    })),
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(
    request,
    "dealer_api",
    `meta-webhook-mgmt:${clientIp(request)}`,
  );
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;

  const gate = await requireFeature(account.id, "ad_manager");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");
  const pageId = body.page_id ? String(body.page_id) : "";
  if (!pageId) {
    return NextResponse.json({ error: "page_id_required" }, { status: 400 });
  }

  if (action === "subscribe") {
    const result = await subscribePageToLeadgen(account.id, pageId, user.id);
    revalidatePath("/portal/ads");
    return NextResponse.json(result, {
      status: result.ok ? 200 : 400,
    });
  }

  if (action === "unsubscribe") {
    const result = await unsubscribePageFromLeadgen(account.id, pageId, user.id);
    revalidatePath("/portal/ads");
    return NextResponse.json(result, {
      status: result.ok ? 200 : 400,
    });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
