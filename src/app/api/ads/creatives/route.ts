import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  attachLocalPreview,
  createCreative,
  listCreatives,
  validateCreative,
} from "@/lib/ads/creatives";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const creatives = await listCreatives(ctx.account.id);
  return NextResponse.json({
    creatives,
    note: "Local previews are not Meta-generated. Media credentials are never returned.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(
    request,
    "dealer_api",
    `ads-creatives:${clientIp(request)}`,
  );
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const gate = await requireFeature(ctx.account.id, "meta_creative_manager");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "create");

  if (action === "validate") {
    const result = validateCreative({
      name: String(body.name || ""),
      format: (body.format as "image" | "video" | "carousel") || "image",
      primary_text: body.primary_text ? String(body.primary_text) : null,
      headline: body.headline ? String(body.headline) : null,
      description: body.description ? String(body.description) : null,
      call_to_action: body.call_to_action ? String(body.call_to_action) : null,
      destination_url: body.destination_url ? String(body.destination_url) : null,
      lead_form_id: body.lead_form_id ? String(body.lead_form_id) : null,
      media_mime: body.media_mime ? String(body.media_mime) : null,
      media_bytes: body.media_bytes != null ? Number(body.media_bytes) : null,
      media_width: body.media_width != null ? Number(body.media_width) : null,
      media_height: body.media_height != null ? Number(body.media_height) : null,
      instagram_actor_id: body.instagram_actor_id
        ? String(body.instagram_actor_id)
        : null,
    });
    return NextResponse.json(result);
  }

  if (action === "create") {
    const result = await createCreative(ctx.account.id, {
      name: String(body.name || "Creative"),
      format: (body.format as "image" | "video" | "carousel") || "image",
      primary_text: body.primary_text ? String(body.primary_text) : null,
      headline: body.headline ? String(body.headline) : null,
      description: body.description ? String(body.description) : null,
      call_to_action: body.call_to_action ? String(body.call_to_action) : "SIGN_UP",
      destination_url: body.destination_url ? String(body.destination_url) : null,
      lead_form_id: body.lead_form_id ? String(body.lead_form_id) : null,
      facebook_page_id: body.facebook_page_id ? String(body.facebook_page_id) : null,
      instagram_actor_id: body.instagram_actor_id
        ? String(body.instagram_actor_id)
        : null,
      media_url: body.media_url ? String(body.media_url) : null,
      media_storage_key: body.media_storage_key ? String(body.media_storage_key) : null,
      media_mime: body.media_mime ? String(body.media_mime) : null,
      media_bytes: body.media_bytes != null ? Number(body.media_bytes) : null,
      media_width: body.media_width != null ? Number(body.media_width) : null,
      media_height: body.media_height != null ? Number(body.media_height) : null,
      media_duration_sec:
        body.media_duration_sec != null ? Number(body.media_duration_sec) : null,
      demo: body.demo != null ? Boolean(body.demo) : true,
    });
    if (result.ok && (result.creative as { id?: string })?.id) {
      await attachLocalPreview(ctx.account.id, String((result.creative as { id: string }).id));
    }
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  if (action === "preview") {
    if (!body.creative_id) {
      return NextResponse.json({ error: "creative_id_required" }, { status: 400 });
    }
    const result = await attachLocalPreview(ctx.account.id, String(body.creative_id));
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
