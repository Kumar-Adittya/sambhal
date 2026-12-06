import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  consumeWhatsAppOAuthState,
  exchangeEmbeddedSignupCode,
} from "@/lib/whatsapp/embedded-signup";
import { testWaConnection, saveWaCloudConfig } from "@/lib/whatsapp/cloud-api";
import { syncWaTemplates } from "@/lib/whatsapp/templates";
import { logInfo, logWarn } from "@/lib/observability/logger";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as {
    state?: string;
    code?: string;
    phone_number_id?: string;
    waba_id?: string;
    display_number?: string;
  } | null;
  if (!body?.state || !body.code) {
    return NextResponse.json({ error: "state and code required" }, { status: 400 });
  }
  const okState = await consumeWhatsAppOAuthState(body.state, ctx.account.id);
  if (!okState) {
    return NextResponse.json({ error: "invalid_or_expired_state" }, { status: 400 });
  }
  const result = await exchangeEmbeddedSignupCode({
    accountId: ctx.account.id,
    code: body.code,
    phoneNumberId: body.phone_number_id,
    wabaId: body.waba_id,
    displayNumber: body.display_number,
  });
  if (!result.ok) {
    logWarn("wa.embedded_signup_failed", {
      account_id: ctx.account.id,
      error: result.error,
    });
    return NextResponse.json({ error: result.error, ok: false }, { status: 400 });
  }

  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const platformVerify = (await getPlatformMetaRuntimeConfig()).webhook_verify_token;
  if (platformVerify) {
    await saveWaCloudConfig({
      accountId: ctx.account.id,
      webhookVerifyToken: platformVerify,
      mode: "live",
    });
  }

  const connection = await testWaConnection(ctx.account.id);
  let templates: { ok: boolean; synced: number; error?: string } | null = null;
  if (connection.ok) {
    templates = await syncWaTemplates(ctx.account.id);
  }

  logInfo("wa.embedded_signup_complete", {
    account_id: ctx.account.id,
    connection_ok: connection.ok,
    templates_synced: templates?.synced ?? 0,
  });

  return NextResponse.json({
    ok: true,
    connection,
    templates,
  });
}
