import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as {
    conversation_id?: string;
    action?: "takeover" | "release" | "reply";
    body?: string;
    pause_minutes?: number;
  };

  if (!body.conversation_id) {
    return NextResponse.json({ error: "conversation_id required" }, { status: 400 });
  }

  const conv = await sqlOne(
    `select id from conversations where account_id=$1 and id=$2`,
    [account.id, body.conversation_id],
  );
  if (!conv) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (body.action === "takeover") {
    const minutes = Number(body.pause_minutes || 60);
    await sql(
      `update conversations set
        status='human',
        human_takeover_until = now() + ($3::int || ' minutes')::interval
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, minutes],
    );
  } else if (body.action === "release") {
    await sql(
      `update conversations set status='bot', human_takeover_until=null
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id],
    );
  } else if (body.action === "reply" && body.body) {
    await sql(
      `insert into conversation_messages (conversation_id, account_id, direction, body, is_automated)
       values ($1,$2,'outbound',$3,false)`,
      [body.conversation_id, account.id, String(body.body)],
    );
    await sql(
      `update conversations set last_message_at=now(), unread_count=0, status='human'
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id],
    );
  }

  revalidatePath("/portal/inbox");
  return NextResponse.json({ ok: true });
}
