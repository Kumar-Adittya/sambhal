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
  if (!(await embeddedSignupConfigured())) {
    return NextResponse.json(
      {
        error: "embedded_signup_not_configured",
        detail:
          "Configure Meta App ID, App Secret, and Embedded Signup config ID in Super Admin Meta platform (or env). Live verification remains BLOCKED until Meta App Review.",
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
