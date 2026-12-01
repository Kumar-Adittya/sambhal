import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  connectPortal,
  disconnectPortal,
  listPortalIntegrations,
} from "@/lib/integrations/portals/service";
import { isPortalCode } from "@/lib/integrations/portals/types";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const portals = await listPortalIntegrations(account.id);
  return NextResponse.json({ portals });
}

export async function POST(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "connect");
  const portalCode = String(body.portal_code || "");
  if (!isPortalCode(portalCode)) {
    return NextResponse.json({ error: "invalid portal_code" }, { status: 400 });
  }

  if (action === "disconnect") {
    await disconnectPortal({
      accountId: account.id,
      portalCode,
      actorUserId: user.id,
    });
    revalidatePath("/portal/integrations");
    revalidatePath("/portal/distribution");
    return NextResponse.json({ ok: true });
  }

  const mode = body.mode === "live" ? "live" : "demo";
  const credentials =
    body.credentials && typeof body.credentials === "object"
      ? (body.credentials as Record<string, string>)
      : undefined;

  const result = await connectPortal({
    accountId: account.id,
    portalCode,
    mode,
    credentials,
    actorUserId: user.id,
  });

  revalidatePath("/portal/integrations");
  revalidatePath("/portal/distribution");
  return NextResponse.json({ ok: result.ok, result });
}
