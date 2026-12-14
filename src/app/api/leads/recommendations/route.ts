import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  propertyShareMessage,
  recommendPropertiesForLead,
} from "@/lib/leads/property-recommendations";
import { sendWhatsAppText, shouldForceWhatsAppDemo } from "@/lib/whatsapp/cloud-api";
import { leadHasWhatsAppConsent } from "@/lib/automations/welcome";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const leadId = url.searchParams.get("lead_id");
  if (!leadId) return NextResponse.json({ error: "lead_id required" }, { status: 400 });

  const result = await recommendPropertiesForLead({
    accountId: account.id,
    leadId,
    accountSlug: account.slug,
    limit: 2,
  });
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, profile } = _apiCtx;
  const body = (await request.json()) as {
    lead_id?: string;
    listing_id?: string;
  };
  if (!body.lead_id || !body.listing_id) {
    return NextResponse.json({ error: "lead_id and listing_id required" }, { status: 400 });
  }

  const lead = await sqlOne<{
    id: string;
    name: string | null;
    mobile: string;
    consent: boolean;
    whatsapp_consent: boolean | null;
  }>(`select * from leads where account_id=$1 and id=$2`, [account.id, body.lead_id]);
  if (!lead) return NextResponse.json({ error: "lead_not_found" }, { status: 404 });
  if (!leadHasWhatsAppConsent(lead)) {
    return NextResponse.json(
      { error: "whatsapp_consent_required", message: "Cannot share via WhatsApp without consent." },
      { status: 403 },
    );
  }

  const { matches } = await recommendPropertiesForLead({
    accountId: account.id,
    leadId: lead.id,
    accountSlug: account.slug,
    limit: 50,
  });
  const property = matches.find((m) => m.listing_id === body.listing_id);
  if (!property) {
    return NextResponse.json({ error: "listing_not_in_matches" }, { status: 404 });
  }

  const message = propertyShareMessage({
    customerName: lead.name || "there",
    dealerName: profile?.business_name || account.product_name || "Sambhaal",
    property,
  });

  const send = await sendWhatsAppText({
    accountId: account.id,
    toWaId: lead.mobile,
    body: message,
    forceDemo: await shouldForceWhatsAppDemo(account.id, account.is_demo),
  });

  return NextResponse.json({
    ok: send.ok,
    delivery_status: send.delivery_status,
    simulated: send.ok ? send.simulated : false,
    error: send.ok ? null : "error" in send ? send.error : null,
    message_preview: message.slice(0, 200),
    microsite_url: property.microsite_url,
  });
}
