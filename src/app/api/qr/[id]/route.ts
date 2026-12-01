import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getQrPosterPayload, requestOrigin } from "@/lib/qr-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await context.params;
  const payload = await getQrPosterPayload(account.id, id, requestOrigin(request));
  if (!payload) {
    return NextResponse.json({ error: "QR not found" }, { status: 404 });
  }
  return NextResponse.json(payload);
}
