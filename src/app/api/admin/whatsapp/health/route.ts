import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";

export const dynamic = "force-dynamic";

/** Super-admin WhatsApp staging / connection health (no secret values). */
export async function GET() {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;
  const report = await getWhatsAppAdminHealthReport();
  return NextResponse.json(report);
}
