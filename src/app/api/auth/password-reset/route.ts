import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { logInfo, maskPii } from "@/lib/observability/logger";
import {
  buildResetUrl,
  createPasswordResetToken,
  deliverPasswordResetEmail,
  isDevPasswordResetReveal,
} from "@/lib/auth/password-reset";

const OPAQUE_MESSAGE =
  "If an account exists for that email, you will receive password reset instructions shortly.";

/**
 * Request a password-reset email. Response is intentionally opaque to avoid account enumeration.
 * In local/non-production, `devResetUrl` is returned when a token was created so QA can proceed
 * without SES.
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "password_reset");
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  logInfo("auth.password_reset_requested", { email: email ? maskPii(email) : null });

  if (!email) {
    return NextResponse.json({ ok: true, message: OPAQUE_MESSAGE });
  }

  const created = await createPasswordResetToken(email);
  if (!created) {
    return NextResponse.json({ ok: true, message: OPAQUE_MESSAGE });
  }

  const resetUrl = buildResetUrl(created.rawToken, request);
  const delivery = await deliverPasswordResetEmail({
    to: created.email,
    name: created.name,
    resetUrl,
  });

  logInfo("auth.password_reset_delivery", {
    email: maskPii(created.email),
    ok: delivery.ok,
    simulated: delivery.simulated,
    provider: delivery.provider,
    error: delivery.error || null,
  });

  const payload: {
    ok: true;
    message: string;
    emailSent: boolean;
    devResetUrl?: string;
  } = {
    ok: true,
    message: OPAQUE_MESSAGE,
    emailSent: delivery.ok && !delivery.simulated,
  };

  if (isDevPasswordResetReveal()) {
    payload.devResetUrl = resetUrl;
  }

  return NextResponse.json(payload);
}
