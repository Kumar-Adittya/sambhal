import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import type { MediaModule } from "@/lib/media-rules";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

/**
 * Start an upload. Body: { module, role, entity_id?, file_name, mime_type, size }.
 * Tenant always comes from the session. Returns the pending asset and where to PUT the bytes:
 * a short-lived presigned bucket URL (direct mode) or /api/media/uploads/:id (server mode).
 * After the PUT, call POST /api/media/uploads/:id/complete (direct mode only).
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const mediaModule = String(body.module || "") as MediaModule;
  const role = String(body.role || "");
  const entityId = body.entity_id ? String(body.entity_id) : null;
  try {
    const svc = await import("@/lib/storage/media-service");
    await svc.assertEntityBelongsToTenant(account.id, mediaModule, entityId);
    const { asset, upload } = await svc.getSignedUploadUrl({
      tenant: { id: account.id, slug: account.slug },
      target: {
        module: mediaModule,
        role,
        entityType: entityId ? entityTypeFor(mediaModule) : null,
        entityId: entityId || (needsEntity(mediaModule) ? svc.PENDING_ENTITY : null),
      },
      fileName: String(body.file_name || "file"),
      mimeType: String(body.mime_type || ""),
      size: Number(body.size || 0),
      uploadedBy: user.id,
      sortOrder: Number(body.sort_order || 0) || 0,
    });
    return NextResponse.json({ asset: svc.toClientAsset(asset), upload }, { status: 201 });
  } catch (error) {
    return mediaErrorResponse(error);
  }
}

function needsEntity(module: MediaModule) {
  return ["properties", "microsites", "agents", "users", "campaigns", "whatsapp"].includes(module);
}

function entityTypeFor(module: MediaModule) {
  const map: Partial<Record<MediaModule, string>> = {
    properties: "listing",
    microsites: "microsite",
    agents: "user",
    users: "user",
    campaigns: "campaign",
    whatsapp: "conversation",
  };
  return map[module] ?? null;
}
