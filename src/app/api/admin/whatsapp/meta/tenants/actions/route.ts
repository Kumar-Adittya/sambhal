import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import { adminTenantConnectionAction } from "@/lib/whatsapp/platform-meta";
import { probeMetaConnectivity } from "@/lib/whatsapp/meta-connectivity";

export const dynamic = "force-dynamic";

const ACTIONS = new Set([
  "diagnostics",
  "request_reauth",
  "suspend",
  "unsuspend",
  "disconnect",
  "disconnect_purge",
]);

/**
 * Safeguarded Super Admin tenant WhatsApp connection actions.
 * Never returns conversation content.
 */
export async function POST(req: Request) {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;

  let body: {
    account_id?: string;
    action?: string;
    confirm?: boolean;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const accountId = body.account_id?.trim();
  const action = body.action?.trim();
  if (!accountId) {
    return NextResponse.json({ error: "account_id_required" }, { status: 400 });
  }
  if (!action || !ACTIONS.has(action)) {
    return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  }

  if (action === "diagnostics") {
    const result = await probeMetaConnectivity(accountId);
    return NextResponse.json({ ok: true, action, result });
  }

  if (
    (action === "suspend" ||
      action === "unsuspend" ||
      action === "disconnect" ||
      action === "disconnect_purge") &&
    !body.confirm
  ) {
    return NextResponse.json(
      { error: "confirm_required", message: "Pass confirm:true for destructive actions." },
      { status: 400 },
    );
  }

  const result = await adminTenantConnectionAction({
    actorUserId: gate.user.id,
    accountId,
    action: action as
      | "request_reauth"
      | "suspend"
      | "unsuspend"
      | "disconnect"
      | "disconnect_purge",
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json({ ok: true, action: result.action });
}
