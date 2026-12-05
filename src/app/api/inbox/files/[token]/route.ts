import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getInboxAttachmentByToken } from "@/lib/inbox/queries";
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

  const row = await getInboxAttachmentByToken(account.id, token);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const bytes = Buffer.from(row.content_base64, "base64");
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": row.mime_type,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `inline; filename="${row.file_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
