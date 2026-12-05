import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  consumeWhatsAppOAuthState,
  exchangeEmbeddedSignupCode,
} from "@/lib/whatsapp/embedded-signup";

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
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
