import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  createWhatsAppOAuthState,
  embeddedSignupConfigured,
} from "@/lib/whatsapp/embedded-signup";

export async function POST() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  if (!embeddedSignupConfigured()) {
    return NextResponse.json(
      {
        error: "embedded_signup_not_configured",
        detail:
          "Set META_APP_ID, META_APP_SECRET, and WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID. Live verification remains BLOCKED until Meta App Review.",
      },
      { status: 503 },
    );
  }
  const session = await createWhatsAppOAuthState({
    accountId: ctx.account.id,
    userId: ctx.user.id,
  });
  return NextResponse.json(session);
}
