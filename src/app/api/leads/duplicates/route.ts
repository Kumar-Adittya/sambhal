import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { findDuplicateLeads } from "@/lib/leads/manage";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getApiDealerContext } from "@/lib/session";

/** Likely duplicates by phone (last 10 digits), email, or portal lead id. */
export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const limited = enforceRateLimit(request, "dealer_api", ctx.account.id);
  if (limited) return limited;
  const url = new URL(request.url);
  const duplicates = await findDuplicateLeads(
    ctx.account.id,
    {
      mobile: url.searchParams.get("mobile"),
      email: url.searchParams.get("email"),
      external_lead_id: url.searchParams.get("external_lead_id"),
    },
    url.searchParams.get("exclude_id"),
  );
  return NextResponse.json({ duplicates });
}
