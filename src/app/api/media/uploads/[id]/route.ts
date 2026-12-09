import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

/** Server-mode upload body: raw file bytes for a pending asset of this tenant. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account } = ctx;
  const { id } = await params;
  let body: Buffer;
  try {
    body = Buffer.from(await request.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "The upload was cut off. Try a smaller file." }, { status: 400 });
  }
  try {
    const svc = await import("@/lib/storage/media-service");
    const asset = await svc.receiveUploadBody({ id: account.id, slug: account.slug }, id, body);
    return NextResponse.json({ asset: svc.toClientAsset(asset) });
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
