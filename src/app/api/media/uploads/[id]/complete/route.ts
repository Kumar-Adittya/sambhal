import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";

/** Direct-mode finish: verify the object in the bucket, check its real type, make a thumbnail. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account } = ctx;
  const { id } = await params;
  try {
    const svc = await import("@/lib/storage/media-service");
    const asset = await svc.completeUpload({ id: account.id, slug: account.slug }, id);
    return NextResponse.json({ asset: svc.toClientAsset(asset) });
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
