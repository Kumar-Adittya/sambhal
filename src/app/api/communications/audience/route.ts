import { NextResponse } from "next/server";
import {
  getSegment,
  listAudienceContacts,
  parseAudienceFilter,
  previewAudience,
} from "@/lib/communications/audience";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    channel?: string;
    filters?: unknown;
    segment_id?: string;
  } | null;
  const channel = String(body?.channel || "");
  if (channel !== "sms" && channel !== "email" && channel !== "whatsapp" && channel !== "call") {
    return NextResponse.json({ error: "channel required" }, { status: 400 });
  }

  const segmentId = body?.segment_id ? String(body.segment_id) : "";
  if (segmentId) {
    const segment = await getSegment(ctx.account.id, segmentId);
    if (!segment) return NextResponse.json({ error: "Segment not found" }, { status: 404 });
    const filters = parseAudienceFilter(segment.filters);
    if (!filters) return NextResponse.json({ error: "invalid segment filters" }, { status: 400 });
    const [preview, contacts] = await Promise.all([
      previewAudience(ctx.account.id, channel, filters),
      listAudienceContacts(ctx.account.id, channel, filters),
    ]);
    return NextResponse.json({
      ...preview,
      segment: { id: segment.id, name: segment.name },
      contacts: contacts.map((c) => ({ id: c.id, name: c.name })),
    });
  }

  const filters = parseAudienceFilter(body?.filters || { match: "and", rules: [] });
  if (!filters) return NextResponse.json({ error: "invalid filters" }, { status: 400 });
  const preview = await previewAudience(ctx.account.id, channel, filters);
  return NextResponse.json(preview);
}
