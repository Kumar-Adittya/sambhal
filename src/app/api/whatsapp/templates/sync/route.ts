import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/billing/feature-governance";
import { getApiDealerContext } from "@/lib/session";
import {
  syncWaTemplates,
  getTemplatesSyncedAt,
  listWaMessageTemplates,
} from "@/lib/whatsapp/templates";
import { logError } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sync Meta message templates for the current dealer WABA into wa_message_templates. */
export async function POST() {
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;

  const feature = await requireFeature(ctx.account.id, "whatsapp_inbox");
  if (!feature.allowed) {
    return NextResponse.json(feature, { status: 402 });
  }

  try {
    const result = await syncWaTemplates(ctx.account.id);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "sync_failed", synced: result.synced },
        { status: 502 },
      );
    }
    return NextResponse.json({
      ok: true,
      synced: result.synced,
      templates_synced_at: await getTemplatesSyncedAt(ctx.account.id),
    });
  } catch (error) {
    logError("wa.templates_sync_api", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "sync_failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || undefined;
  const templates = await listWaMessageTemplates(ctx.account.id, {
    status: status || undefined,
    limit: 200,
  });
  return NextResponse.json({
    ok: true,
    templates_synced_at: await getTemplatesSyncedAt(ctx.account.id),
    templates,
  });
}
