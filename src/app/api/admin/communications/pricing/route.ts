import { NextResponse } from "next/server";
import { asPaise } from "@/lib/communications/money";
import {
  activatePrice,
  insertPriceVersion,
  listPrices,
} from "@/lib/communications/pricing";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  return NextResponse.json({ prices: await listPrices() });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.action === "activate") {
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const row = await activatePrice(
      id,
      ctx.user.id,
      String(body.verification_source || "admin_manual"),
    );
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ price: row });
  }

  const channel = String(body?.channel || "");
  if (!["sms", "email", "whatsapp", "call"].includes(channel)) {
    return NextResponse.json({ error: "channel required" }, { status: 400 });
  }
  const status = String(body?.status || "draft");
  if (!["draft", "verified", "active", "expired"].includes(status)) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }
  try {
    const row = await insertPriceVersion({
      channel,
      category: String(body?.category || "promotional"),
      destination: String(body?.destination || "IN"),
      providerPaise: asPaise(body?.provider_paise),
      markupPaise: asPaise(body?.markup_paise),
      taxBps: asPaise(body?.tax_bps),
      unitLabel: String(body?.unit_label || "message"),
      status: status as "draft" | "verified" | "active" | "expired",
      vendorCostPaise:
        body?.vendor_cost_paise != null ? asPaise(body.vendor_cost_paise) : undefined,
      verifiedBy: ctx.user.id,
      verificationSource: String(body?.verification_source || "admin_create"),
    });
    return NextResponse.json({ price: row }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "invalid pricing" }, { status: 400 });
  }
}
