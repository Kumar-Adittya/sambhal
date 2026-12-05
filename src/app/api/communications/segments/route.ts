import { NextResponse } from "next/server";
import { listSegments, parseAudienceFilter, saveSegment } from "@/lib/communications/audience";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  return NextResponse.json({ segments: await listSegments(ctx.account.id) });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    filters?: unknown;
  } | null;
  const name = String(body?.name || "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const filters = parseAudienceFilter(body?.filters || { match: "and", rules: [] });
  if (!filters) return NextResponse.json({ error: "invalid filters" }, { status: 400 });
  const segment = await saveSegment(ctx.account.id, name, filters);
  return NextResponse.json({ segment }, { status: 201 });
}
