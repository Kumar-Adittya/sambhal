import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import {
  getWaCredentialPublicStatus,
  saveWaCloudConfig,
  testWaConnection,
} from "@/lib/whatsapp/cloud-api";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const gate = await requireFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });
  const status = await getWaCredentialPublicStatus(account.id);
  return NextResponse.json({ whatsapp: status });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const gate = await requireFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "test") {
    const result = await testWaConnection(account.id);
    revalidatePath("/portal/settings");
    revalidatePath("/portal/whatsapp");
    return NextResponse.json(result);
  }

  const status = await saveWaCloudConfig({
    accountId: account.id,
    accessToken: body.access_token != null ? String(body.access_token) : undefined,
    webhookVerifyToken:
      body.webhook_verify_token != null ? String(body.webhook_verify_token) : undefined,
    appSecret: body.app_secret != null ? String(body.app_secret) : undefined,
    phoneNumberId: body.phone_number_id != null ? String(body.phone_number_id) : undefined,
    wabaId: body.waba_id != null ? String(body.waba_id) : undefined,
    displayNumber: body.display_number != null ? String(body.display_number) : undefined,
    tokenExpiresAt: body.token_expires_at != null ? String(body.token_expires_at) : null,
    mode: body.mode === "live" ? "live" : body.mode === "demo" ? "demo" : undefined,
  });

  revalidatePath("/portal/settings");
  revalidatePath("/portal/whatsapp");
  return NextResponse.json({
    ok: true,
    whatsapp: status,
    note: "Credentials stored encrypted server-side. Run connection test before treating as Connected.",
  });
}
