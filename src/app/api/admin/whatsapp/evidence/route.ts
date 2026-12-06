import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import {
  listCertificationEvidence,
  stagingCertificationEnvironment,
} from "@/lib/whatsapp/certification-evidence";

export const dynamic = "force-dynamic";

/** Super-admin read-only staging evidence history (sanitized). */
export async function GET(req: Request) {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;

  const url = new URL(req.url);
  const accountId = url.searchParams.get("account_id")?.trim() || undefined;
  const liveOnly = url.searchParams.get("live_only") === "1";
  const limit = Number(url.searchParams.get("limit") || "50");

  const rows = await listCertificationEvidence({
    accountId,
    environment: stagingCertificationEnvironment(),
    liveOnly,
    limit: Number.isFinite(limit) ? limit : 50,
  });

  return NextResponse.json({
    environment: stagingCertificationEnvironment(),
    count: rows.length,
    evidence: rows,
  });
}
