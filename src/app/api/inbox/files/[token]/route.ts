import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { readInboxAttachmentBytes } from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { token } = await context.params;
  if (!token) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const loaded = await readInboxAttachmentBytes(account.id, token);
  if (!loaded) return NextResponse.json({ error: "not_found" }, { status: 404 });

  return new NextResponse(new Uint8Array(loaded.buffer), {
    status: 200,
    headers: {
      "Content-Type": loaded.mime_type,
      "Content-Length": String(loaded.buffer.byteLength),
      "Content-Disposition": `inline; filename="${loaded.file_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
