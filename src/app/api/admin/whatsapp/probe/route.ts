import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import { probeMetaConnectivity } from "@/lib/whatsapp/meta-connectivity";

export const dynamic = "force-dynamic";

/**
 * Super-admin Meta connectivity probe for one tenant.
 * Does not fabricate success; returns sanitized diagnostics only.
 */
export async function POST(req: Request) {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;

  let body: { account_id?: string } = {};
  try {
    body = (await req.json()) as { account_id?: string };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const accountId = body.account_id?.trim();
  if (!accountId) {
    return NextResponse.json({ error: "account_id_required" }, { status: 400 });
  }

  const result = await probeMetaConnectivity(accountId);
  return NextResponse.json(result);
}
