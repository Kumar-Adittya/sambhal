import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  attachmentFileNameFromUrl,
  isAllowedInboxAttachment,
  isImageAttachmentType,
  isPdfAttachmentType,
  normalizeAttachmentMime,
} from "@/lib/inbox/attachments";
import { sendWhatsAppMedia, sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import { releaseToBot, takeOverConversation } from "@/lib/whatsapp/handover";
import { assignConversation } from "@/lib/whatsapp/agent-routing";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const url = new URL(request.url);
  const since = url.searchParams.get("since");
  const filter = url.searchParams.get("filter") || "all";
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  let rows = await sql<{
    id: string;
    wa_id: string;
    customer_name: string | null;
    status: string;
    inbox_status: string | null;
    unread_count: number;
    human_takeover_until: string | null;
    last_message_at: string | null;
    assigned_to_user_id: string | null;
    lead_id: string | null;
    labels: string[] | null;
    follow_up_required: boolean;
    property_context_id: string | null;
  }>(
    `select id, wa_id, customer_name, status, inbox_status, unread_count,
            human_takeover_until, last_message_at, assigned_to_user_id, lead_id,
            labels, follow_up_required, property_context_id
     from conversations where account_id=$1
     order by coalesce(last_message_at, created_at) desc
     limit 200`,
    [account.id],
  );

  if (filter === "unassigned") {
    rows = rows.filter((r) => !r.assigned_to_user_id);
  } else if (filter === "mine") {
    rows = rows.filter((r) => r.assigned_to_user_id === user.id);
  } else if (filter === "unread") {
    rows = rows.filter((r) => r.unread_count > 0);
  } else if (filter === "follow_up") {
    rows = rows.filter((r) => r.follow_up_required);
  }

  if (q) {
    rows = rows.filter((r) =>
      [r.customer_name, r.wa_id, r.status, r.inbox_status, ...(r.labels || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  if (since) {
    const sinceTs = new Date(since).getTime();
    const newer = rows.filter(
      (r) => r.last_message_at && new Date(r.last_message_at).getTime() > sinceTs,
    );
    return NextResponse.json({
      conversations: newer,
      poll: true,
      server_time: new Date().toISOString(),
    });
  }

  return NextResponse.json({
    conversations: rows,
    server_time: new Date().toISOString(),
  });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const body = (await request.json()) as {
    conversation_id?: string;
    action?:
      | "takeover"
      | "release"
      | "reply"
      | "assign"
      | "status"
      | "labels"
      | "note"
      | "retry"
      | "mark_read"
      | "follow_up"
      | "route";
    body?: string;
    pause_minutes?: number;
    reason?: string;
    assigned_to_user_id?: string | null;
    inbox_status?: string;
    labels?: string[];
    message_id?: string;
    follow_up_required?: boolean;
    attachment_url?: string;
    attachment_type?: string;
  };

  if (!body.conversation_id) {
    return NextResponse.json({ error: "conversation_id required" }, { status: 400 });
  }

  const conv = await sqlOne<{
    id: string;
    wa_id: string;
    customer_name: string | null;
  }>(`select id, wa_id, customer_name from conversations where account_id=$1 and id=$2`, [
    account.id,
    body.conversation_id,
  ]);
  if (!conv) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (body.action === "takeover") {
    await takeOverConversation({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: user.id,
      reason: body.reason || "agent_takeover",
      pauseMinutes: Number(body.pause_minutes || 60),
    });
  } else if (body.action === "release") {
    await releaseToBot({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: user.id,
      reason: body.reason || "release_to_bot",
    });
  } else if (body.action === "route") {
    const result = await assignConversation({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: body.assigned_to_user_id,
    });
    revalidatePath("/portal/inbox");
    return NextResponse.json(result);
  } else if (body.action === "assign") {
    await sql(
      `update conversations set
         assigned_to_user_id=$3::uuid,
         inbox_status=case when $3::uuid is null then 'open' else 'assigned' end,
         status=case when $3::uuid is null then status else 'assigned' end
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, body.assigned_to_user_id ?? null],
    );
  } else if (body.action === "status" && body.inbox_status) {
    const allowed = ["open", "pending", "assigned", "resolved"];
    if (!allowed.includes(body.inbox_status)) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }
    await sql(
      `update conversations set
         inbox_status=$3,
         status=case
           when $3='resolved' then 'resolved'
           when $3='assigned' then 'assigned'
           when $3='pending' then 'pending'
           else 'open'
         end
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, body.inbox_status],
    );
  } else if (body.action === "labels" && Array.isArray(body.labels)) {
    await sql(
      `update conversations set labels=$3::text[] where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, body.labels],
    );
  } else if (body.action === "follow_up") {
    await sql(
      `update conversations set follow_up_required=$3 where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, Boolean(body.follow_up_required)],
    );
  } else if (body.action === "mark_read") {
    await sql(
      `update conversations set unread_count=0 where account_id=$1 and id=$2`,
      [account.id, body.conversation_id],
    );
  } else if (body.action === "note" && body.body) {
    await sql(
      `insert into conversation_messages
        (conversation_id, account_id, direction, body, is_automated, delivery_status)
       values ($1,$2,'note',$3,false,'pending')`,
      [body.conversation_id, account.id, String(body.body)],
    );
  } else if (body.action === "retry" && body.message_id) {
    const msg = await sqlOne<{
      id: string;
      body: string;
      delivery_status: string;
      retry_count: number;
    }>(
      `select id, body, delivery_status, retry_count from conversation_messages
       where account_id=$1 and conversation_id=$2 and id=$3 and direction='outbound'`,
      [account.id, body.conversation_id, body.message_id],
    );
    if (!msg || msg.delivery_status !== "failed") {
      return NextResponse.json({ error: "not_retryable" }, { status: 400 });
    }
    const send = await sendWhatsAppText({
      accountId: account.id,
      toWaId: conv.wa_id,
      body: msg.body,
      forceDemo: account.is_demo,
    });
    await sql(
      `update conversation_messages set
         delivery_status=$3,
         provider_message_id=coalesce($4, provider_message_id),
         error_message=$5,
         retry_count=retry_count+1
       where id=$1 and account_id=$2`,
      [
        msg.id,
        account.id,
        send.delivery_status,
        send.ok && "provider_message_id" in send ? send.provider_message_id : null,
        send.ok ? null : "error" in send ? send.error : null,
      ],
    );
    revalidatePath("/portal/inbox");
    return NextResponse.json({ ok: send.ok, delivery_status: send.delivery_status });
  } else if (body.action === "reply") {
    const textBody = String(body.body || "").trim();
    const attachmentUrl = body.attachment_url ? String(body.attachment_url) : "";
    const attachmentTypeRaw = body.attachment_type ? String(body.attachment_type) : "";
    const fileAttachment =
      attachmentUrl &&
      attachmentTypeRaw !== "brochure" &&
      (isAllowedInboxAttachment(attachmentTypeRaw) ||
        isImageAttachmentType(attachmentTypeRaw) ||
        isPdfAttachmentType(attachmentTypeRaw) ||
        attachmentUrl.startsWith("data:"));

    if (!textBody && !attachmentUrl) {
      return NextResponse.json({ error: "body_or_attachment_required" }, { status: 400 });
    }

    const mime =
      normalizeAttachmentMime(attachmentTypeRaw) ||
      (attachmentUrl.startsWith("data:")
        ? normalizeAttachmentMime(/^data:([^;]+)/i.exec(attachmentUrl)?.[1] || "")
        : null);

    let send;
    if (fileAttachment && mime) {
      send = await sendWhatsAppMedia({
        accountId: account.id,
        toWaId: conv.wa_id,
        attachmentUrl,
        attachmentType: mime,
        caption: textBody || null,
        fileName: attachmentFileNameFromUrl(attachmentUrl, "attachment"),
        forceDemo: account.is_demo,
      });
      // Also send caption as text when Meta media caption is empty and user typed more —
      // media call already includes caption when present.
    } else if (textBody) {
      send = await sendWhatsAppText({
        accountId: account.id,
        toWaId: conv.wa_id,
        body: textBody,
        forceDemo: account.is_demo,
      });
    } else {
      // brochure / link-only attachment: send the body (may be empty) as text with stored URL
      send = await sendWhatsAppText({
        accountId: account.id,
        toWaId: conv.wa_id,
        body: textBody || attachmentUrl,
        forceDemo: account.is_demo,
      });
    }

    const storedBody =
      textBody ||
      (fileAttachment
        ? `Attachment: ${attachmentFileNameFromUrl(attachmentUrl, mime?.startsWith("image/") ? "image" : "document")}`
        : attachmentUrl);

    await sql(
      `insert into conversation_messages
        (conversation_id, account_id, direction, body, is_automated,
         delivery_status, provider_message_id, error_message,
         attachment_url, attachment_type)
       values ($1,$2,'outbound',$3,false,$4,$5,$6,$7,$8)`,
      [
        body.conversation_id,
        account.id,
        storedBody,
        send.delivery_status,
        send.ok && "provider_message_id" in send ? send.provider_message_id : null,
        send.ok ? null : "error" in send ? send.error : null,
        attachmentUrl || null,
        fileAttachment && mime ? mime : attachmentTypeRaw || null,
      ],
    );
    await takeOverConversation({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: user.id,
      reason: "agent_reply",
      pauseMinutes: Number(body.pause_minutes || 60),
    });
    await sql(
      `update conversations set last_message_at=now(), unread_count=0
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id],
    );

    revalidatePath("/portal/inbox");
    return NextResponse.json({
      ok: send.ok,
      delivery_status: send.delivery_status,
      simulated: send.ok ? send.simulated : false,
      error: send.ok ? null : "error" in send ? send.error : null,
    });
  }

  revalidatePath("/portal/inbox");
  return NextResponse.json({ ok: true });
}
