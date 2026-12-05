import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import {
  INBOX_ATTACHMENT_MAX_BYTES,
  isAllowedInboxAttachment,
  normalizeAttachmentMime,
} from "@/lib/inbox/attachments";
import { getApiDealerContext } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_multipart" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file_required" }, { status: 400 });
  }

  const name = (file.name || "attachment").slice(0, 180);
  const mime = normalizeAttachmentMime(file.type, name);
  if (!mime || !isAllowedInboxAttachment(mime, name)) {
    return NextResponse.json(
      { error: "Only PDF and image files (JPEG, PNG, GIF, WebP, BMP, HEIC) are allowed." },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: "empty_file" }, { status: 400 });
  }
  if (file.size > INBOX_ATTACHMENT_MAX_BYTES) {
    return NextResponse.json(
      { error: `File must be under ${Math.round(INBOX_ATTACHMENT_MAX_BYTES / (1024 * 1024))}MB.` },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const url = `data:${mime};base64,${buffer.toString("base64")}`;

  return NextResponse.json({
    ok: true,
    url,
    type: mime,
    name,
    size: file.size,
    mime,
  });
}
