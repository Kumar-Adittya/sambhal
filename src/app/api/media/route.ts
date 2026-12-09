import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import type { MediaModule } from "@/lib/media-rules";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

/** List this tenant's files. Query: module, entity_id, role. */
export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  try {
    const svc = await import("@/lib/storage/media-service");
    const rows = await svc.listTenantFiles(ctx.account.id, {
      module: (url.searchParams.get("module") || undefined) as MediaModule | undefined,
      entityId: url.searchParams.get("entity_id") || undefined,
      role: url.searchParams.get("role") || undefined,
    });
    return NextResponse.json({ files: rows.map(svc.toClientAsset) });
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
