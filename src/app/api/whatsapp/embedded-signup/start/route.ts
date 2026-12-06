import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  createWhatsAppOAuthState,
  embeddedSignupConfigured,
} from "@/lib/whatsapp/embedded-signup";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await ensureSeeded();
  const limitedIp = enforceRateLimit(
    request,
    "dealer_api",
    `wa-es-start:${clientIp(request)}`,
  );
  if (limitedIp) return limitedIp;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;

  const limitedAcct = enforceRateLimit(
    request,
    "dealer_api",
    `wa-es-start:acct:${ctx.account.id}`,
  );
  if (limitedAcct) return limitedAcct;

  const gate = await requireFeature(ctx.account.id, "whatsapp_inbox");
  if (!gate.allowed) {
    return NextResponse.json(gate, { status: 402 });
  }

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
