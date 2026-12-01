import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { logInfo, maskPii } from "@/lib/observability/logger";

/**
 * Password-reset request endpoint (rate-limited).
 * Full email/token reset delivery is not implemented in V1 — responses are
 * intentionally opaque to avoid account enumeration.
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "password_reset");
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  if (email) {
    logInfo("auth.password_reset_requested", { email: maskPii(email) });
  }

  return NextResponse.json({
    ok: true,
    message:
      "If an account exists for that email, reset instructions will be sent when password reset delivery is enabled.",
  });
}
