import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { getQrPosterPayload, requestOrigin } from "@/lib/qr-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const { id } = await context.params;
  const payload = await getQrPosterPayload(account.id, id, requestOrigin(request));
  if (!payload) {
    return NextResponse.json({ error: "QR not found" }, { status: 404 });
  }
  return NextResponse.json(payload);
}
