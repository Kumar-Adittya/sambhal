import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { changePasswordForUser } from "@/lib/auth/password-reset";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "password_reset");
  if (limited) return limited;

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };

  const result = await changePasswordForUser(
    user.id,
    String(body.currentPassword || ""),
    String(body.newPassword || ""),
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, message: "Password updated." });
}
