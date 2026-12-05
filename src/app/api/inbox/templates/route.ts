import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { listInboxTemplates } from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const templates = await listInboxTemplates(account.id);
  return NextResponse.json({ templates });
}
