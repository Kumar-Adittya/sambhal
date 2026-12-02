import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";

/**
 * Public self-registration is disabled.
 * Dealer accounts are created by Sambhal after a booked demo / ops setup.
 * Callers must use /login with issued credentials.
 */
export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "register", "slug-check");
  if (limited) return limited;
  return NextResponse.json(
    {
      error: "registration_disabled",
      message: "Public registration is closed. Book a demo or sign in with credentials issued by Sambhaal.",
    },
    { status: 403 },
  );
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "register");
  if (limited) return limited;
  return NextResponse.json(
    {
      error: "registration_disabled",
      message: "Public registration is closed. Book a demo or sign in with credentials issued by Sambhaal.",
    },
    { status: 403 },
  );
}
