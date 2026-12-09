import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;
  const svc = await import("@/lib/storage/media-service");
  const asset = await svc.getFileMetadata(ctx.account.id, id);
  if (!asset) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ asset: svc.toClientAsset(asset) });
}

/** Delete a file of this tenant (row marked deleted, object removed from storage). */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;
  try {
    const svc = await import("@/lib/storage/media-service");
    const ok = await svc.deleteFile(ctx.account.id, id);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
