import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { consumePasswordResetToken } from "@/lib/auth/password-reset";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "password_reset");
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as {
    token?: string;
    password?: string;
  };
  const token = String(body.token || "");
  const password = String(body.password || "");

  const result = await consumePasswordResetToken(token, password);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    message: "Password updated. You can sign in with your new password.",
  });
}
