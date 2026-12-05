import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getConversationMessagesPage } from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversation_id");
  if (!conversationId) {
    return NextResponse.json({ error: "conversation_id required" }, { status: 400 });
  }

  const owned = await sqlOne(
    `select id from conversations where account_id=$1 and id=$2`,
    [account.id, conversationId],
  );
  if (!owned) return NextResponse.json({ error: "not found" }, { status: 404 });

  const before = url.searchParams.get("before");
  const limit = Number(url.searchParams.get("limit") || 50);
  const page = await getConversationMessagesPage(account.id, conversationId, {
    before,
    limit,
  });

  return NextResponse.json({
    messages: page.messages,
    has_more: page.hasMore,
    next_before: page.nextBefore,
  });
}
