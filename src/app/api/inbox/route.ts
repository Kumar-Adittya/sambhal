import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { recordConversationAudit } from "@/lib/inbox/audit";
import {
  attachmentFileNameFromUrl,
  isAllowedInboxAttachment,
  isImageAttachmentType,
  isPdfAttachmentType,
  normalizeAttachmentMime,
} from "@/lib/inbox/attachments";
import { assertInboxOutboundAllowed, getApprovedWaTemplate } from "@/lib/inbox/compliance";
import {
  assertBrochuresOwned,
  assertQuotationsOwned,
  searchConversations,
} from "@/lib/inbox/queries";
import { getApiDealerContext } from "@/lib/session";
import { assignConversation, listEligibleAgents } from "@/lib/whatsapp/agent-routing";
import {
  sendWhatsAppMedia,
  sendWhatsAppText,
  sendWhatsAppTemplate,
  shouldForceWhatsAppDemo,
} from "@/lib/whatsapp/cloud-api";
import {
  normalizeTemplateBodyParams,
  planWhatsAppTemplateSend,
} from "@/lib/whatsapp/templates";
import { releaseToBot, takeOverConversation } from "@/lib/whatsapp/handover";

async function resolveMediaDataUrl(
  accountId: string,
  attachmentUrl: string,
): Promise<string | null> {
  if (attachmentUrl.startsWith("data:")) return attachmentUrl;
  const tokenMatch = /\/api\/inbox\/files\/([^/?#]+)/i.exec(attachmentUrl);
  if (!tokenMatch) return null;
  const token = decodeURIComponent(tokenMatch[1]!);
  const { readInboxAttachmentBytes } = await import("@/lib/inbox/queries");
  const loaded = await readInboxAttachmentBytes(accountId, token);
  if (!loaded) return null;
  return `data:${loaded.mime_type};base64,${loaded.buffer.toString("base64")}`;
}

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const url = new URL(request.url);
  const since = url.searchParams.get("since");
  const filter = url.searchParams.get("filter") || "all";
  const status = url.searchParams.get("status") || "all";
  const q = (url.searchParams.get("q") || "").trim();
  const limit = Number(url.searchParams.get("limit") || 30);
  const offset = Number(url.searchParams.get("offset") || 0);
  const agents = url.searchParams.get("agents") === "1";

  if (agents) {
    const eligible = await listEligibleAgents(account.id);
    const allAgents = await sql<{ id: string; name: string }>(
      `select id, name from portal_users where account_id=$1 and active=true order by name`,
      [account.id],
    );
    return NextResponse.json({ agents: allAgents, eligible });
  }

  const result = await searchConversations(account.id, {
    q,
    filter,
    status,
    userId: user.id,
    limit,
    offset,
  });

  if (since) {
    const sinceTs = new Date(since).getTime();
    const newer = result.rows.filter(
      (r) => r.last_message_at && new Date(r.last_message_at).getTime() > sinceTs,
    );
    return NextResponse.json({
      conversations: newer,
      poll: true,
      counts: result.counts,
      server_time: new Date().toISOString(),
    });
  }

  return NextResponse.json({
    conversations: result.rows,
    total: result.total,
    next_offset: result.nextOffset,
    counts: result.counts,
    limit: result.limit,
    offset: result.offset,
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
    brochure_ids?: string[];
    quotation_ids?: string[];
    template_name?: string;
    template_language?: string;
    template_variables?: unknown;
    uses_approved_template?: boolean;
  };

  if (!body.conversation_id) {
    return NextResponse.json({ error: "conversation_id required" }, { status: 400 });
  }

  // Demo tenants with Live Cloud API connected must send to Meta (not demo_simulated).
  const forceDemo = await shouldForceWhatsAppDemo(account.id, account.is_demo);

  const conv = await sqlOne<{
    id: string;
    wa_id: string;
    customer_name: string | null;
    lead_id: string | null;
    assigned_to_user_id: string | null;
    inbox_status: string | null;
    follow_up_required: boolean;
  }>(
    `select id, wa_id, customer_name, lead_id, assigned_to_user_id, inbox_status, follow_up_required
     from conversations where account_id=$1 and id=$2`,
    [account.id, body.conversation_id],
  );
  if (!conv) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (body.action === "takeover") {
    await takeOverConversation({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: user.id,
      reason: body.reason || "agent_takeover",
      pauseMinutes: Number(body.pause_minutes || 60),
    });
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "takeover",
      fromValue: "BOT_ACTIVE",
      toValue: "HUMAN_TAKEOVER",
      detail: { reason: body.reason || "agent_takeover" },
    });
  } else if (body.action === "release") {
    await releaseToBot({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: user.id,
      reason: body.reason || "release_to_bot",
    });
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "release",
      fromValue: "HUMAN_TAKEOVER",
      toValue: "BOT_ACTIVE",
      detail: { reason: body.reason || "release_to_bot" },
    });
  } else if (body.action === "route") {
    const result = await assignConversation({
      accountId: account.id,
      conversationId: body.conversation_id,
      agentUserId: body.assigned_to_user_id,
      strategy: body.assigned_to_user_id ? "manual" : undefined,
      leadId: conv.lead_id,
    });
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "route",
      fromValue: conv.assigned_to_user_id,
      toValue: result.assigned && "agent" in result ? result.agent.id : null,
      detail: result as unknown as Record<string, unknown>,
    });
    revalidatePath("/portal/inbox");
    return NextResponse.json(result);
  } else if (body.action === "assign") {
    const prev = conv.assigned_to_user_id;
    if (body.assigned_to_user_id) {
      const owned = await sqlOne(
        `select id from portal_users where account_id=$1 and id=$2 and active=true`,
        [account.id, body.assigned_to_user_id],
      );
      if (!owned) {
        return NextResponse.json({ error: "invalid_assignee" }, { status: 400 });
      }
    }
    await sql(
      `update conversations set
         assigned_to_user_id=$3::uuid,
         inbox_status=case when $3::uuid is null then 'open' else 'assigned' end,
         status=case when $3::uuid is null then status else 'assigned' end
       where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, body.assigned_to_user_id ?? null],
    );
    if (body.assigned_to_user_id && body.assigned_to_user_id !== prev) {
      try {
        const { notifyChatAssigned } = await import("@/lib/notifications");
        await notifyChatAssigned({
          accountId: account.id,
          userId: String(body.assigned_to_user_id),
          conversationId: body.conversation_id,
          leadId: conv.lead_id,
          detail: "Manually assigned in Inbox.",
        });
      } catch {
        /* ignore */
      }
    }
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "assign",
      fromValue: prev,
      toValue: body.assigned_to_user_id ?? null,
    });
  } else if (body.action === "status" && body.inbox_status) {
    const allowed = ["open", "pending", "assigned", "resolved"];
    if (!allowed.includes(body.inbox_status)) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }
    const prev = conv.inbox_status;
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
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "status",
      fromValue: prev,
      toValue: body.inbox_status,
    });
  } else if (body.action === "labels" && Array.isArray(body.labels)) {
    await sql(
      `update conversations set labels=$3::text[] where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, body.labels],
    );
  } else if (body.action === "follow_up") {
    const next = Boolean(body.follow_up_required);
    await sql(
      `update conversations set follow_up_required=$3 where account_id=$1 and id=$2`,
      [account.id, body.conversation_id, next],
    );
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "follow_up",
      fromValue: String(conv.follow_up_required),
      toValue: String(next),
    });
  } else if (body.action === "mark_read") {
    await sql(
      `update conversations set unread_count=0 where account_id=$1 and id=$2`,
      [account.id, body.conversation_id],
    );
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "mark_read",
    });
  } else if (body.action === "note" && body.body) {
    await sql(
      `insert into conversation_messages
        (conversation_id, account_id, direction, body, is_automated, delivery_status, created_by_user_id)
       values ($1,$2,'note',$3,false,'pending',$4)`,
      [body.conversation_id, account.id, String(body.body), user.id],
    );
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "note",
    });
  } else if (body.action === "retry" && body.message_id) {
    const msg = await sqlOne<{
      id: string;
      body: string;
      delivery_status: string;
      retry_count: number;
      attachment_url: string | null;
      attachment_type: string | null;
      provider_message_id: string | null;
    }>(
      `select id, body, delivery_status, retry_count, attachment_url, attachment_type, provider_message_id
       from conversation_messages
       where account_id=$1 and conversation_id=$2 and id=$3 and direction='outbound'`,
      [account.id, body.conversation_id, body.message_id],
    );
    if (!msg || msg.delivery_status !== "failed") {
      return NextResponse.json({ error: "not_retryable" }, { status: 400 });
    }
    // Prevent duplicate provider sends if a previous attempt already got an id
    if (msg.provider_message_id) {
      return NextResponse.json({ ok: true, delivery_status: "sent", deduped: true });
    }

    const gate = await assertInboxOutboundAllowed({
      accountId: account.id,
      conversationId: body.conversation_id,
      waId: conv.wa_id,
      leadId: conv.lead_id,
      forceDemo,
    });
    if (!gate.ok) {
      return NextResponse.json({ ok: false, error: gate.error, code: gate.code }, { status: 403 });
    }

    let send;
    if (msg.attachment_url && msg.attachment_type && msg.attachment_type !== "brochure") {
      const dataUrl = await resolveMediaDataUrl(account.id, msg.attachment_url);
      send = await sendWhatsAppMedia({
        accountId: account.id,
        toWaId: conv.wa_id,
        attachmentUrl: dataUrl || msg.attachment_url,
        attachmentType: msg.attachment_type,
        caption: msg.body,
        forceDemo,
      });
    } else {
      send = await sendWhatsAppText({
        accountId: account.id,
        toWaId: conv.wa_id,
        body: msg.body,
        forceDemo,
      });
    }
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
    let attachmentUrl = body.attachment_url ? String(body.attachment_url) : "";
    const attachmentTypeRaw = body.attachment_type ? String(body.attachment_type) : "";

    if (Array.isArray(body.brochure_ids) && body.brochure_ids.length) {
      const owned = await assertBrochuresOwned(account.id, body.brochure_ids);
      if (owned.length !== body.brochure_ids.length) {
        return NextResponse.json({ error: "brochure_not_owned" }, { status: 403 });
      }
    }
    if (Array.isArray(body.quotation_ids) && body.quotation_ids.length) {
      const owned = await assertQuotationsOwned(account.id, body.quotation_ids);
      if (owned.length !== body.quotation_ids.length) {
        return NextResponse.json({ error: "quotation_not_owned" }, { status: 403 });
      }
    }

    const usesApprovedTemplate = Boolean(body.uses_approved_template || body.template_name);
    let approvedTpl: Awaited<ReturnType<typeof getApprovedWaTemplate>> = null;
    if (body.template_name) {
      approvedTpl = await getApprovedWaTemplate(
        account.id,
        body.template_name,
        body.template_language,
      );
      if (!approvedTpl) {
        return NextResponse.json({ error: "template_not_approved" }, { status: 400 });
      }
    }

    const fileAttachment =
      Boolean(attachmentUrl) &&
      attachmentTypeRaw !== "brochure" &&
      (isAllowedInboxAttachment(attachmentTypeRaw) ||
        isImageAttachmentType(attachmentTypeRaw) ||
        isPdfAttachmentType(attachmentTypeRaw) ||
        attachmentUrl.startsWith("data:") ||
        attachmentUrl.includes("/api/inbox/files/"));

    if (!textBody && !attachmentUrl && !usesApprovedTemplate) {
      return NextResponse.json({ error: "body_or_attachment_required" }, { status: 400 });
    }

    const gate = await assertInboxOutboundAllowed({
      accountId: account.id,
      conversationId: body.conversation_id,
      waId: conv.wa_id,
      leadId: conv.lead_id,
      usesApprovedTemplate,
      forceDemo,
    });
    if (!gate.ok) {
      return NextResponse.json({ ok: false, error: gate.error, code: gate.code }, { status: 403 });
    }

    // Live outside 24h: Meta requires a real template message — never free-form text.
    const mustUseMetaTemplate =
      !gate.withinCareWindow && !forceDemo && usesApprovedTemplate;
    if (mustUseMetaTemplate && !approvedTpl) {
      return NextResponse.json(
        { error: "approved_template_required_outside_care_window" },
        { status: 400 },
      );
    }
    if (!gate.withinCareWindow && !forceDemo && fileAttachment && !mustUseMetaTemplate) {
      return NextResponse.json(
        {
          error:
            "Attachments require an open 24-hour customer care window (or send via approved template messaging).",
          code: "outside_care_window_media",
        },
        { status: 403 },
      );
    }

    const mime =
      normalizeAttachmentMime(attachmentTypeRaw) ||
      (attachmentUrl.startsWith("data:")
        ? normalizeAttachmentMime(/^data:([^;]+)/i.exec(attachmentUrl)?.[1] || "")
        : null);

    // Safe lifecycle: insert pending first, then dispatch, then update.
    const storedBody =
      textBody ||
      approvedTpl?.body_preview ||
      (fileAttachment
        ? `Attachment: ${attachmentFileNameFromUrl(attachmentUrl, mime?.startsWith("image/") ? "image" : "document")}`
        : attachmentUrl);

    const pending = await sqlOne<{ id: string }>(
      `insert into conversation_messages
        (conversation_id, account_id, direction, body, is_automated,
         delivery_status, attachment_url, attachment_type, created_by_user_id, template_name)
       values ($1,$2,'outbound',$3,false,'pending',$4,$5,$6,$7)
       returning id`,
      [
        body.conversation_id,
        account.id,
        storedBody,
        attachmentUrl || null,
        fileAttachment && mime ? mime : attachmentTypeRaw || null,
        user.id,
        body.template_name || null,
      ],
    );

    let send;
    try {
      if (mustUseMetaTemplate && approvedTpl) {
        const plan = planWhatsAppTemplateSend({
          components: approvedTpl.components,
          bodyParams: normalizeTemplateBodyParams(body.template_variables),
          customerName: conv.customer_name,
          templateName: approvedTpl.name,
        });
        if (!plan.ok) {
          await sql(
            `update conversation_messages set delivery_status='failed', error_message=$3
             where id=$1 and account_id=$2`,
            [pending!.id, account.id, plan.error || plan.code || "template_unsupported"],
          );
          revalidatePath("/portal/inbox");
          return NextResponse.json(
            { ok: false, error: plan.error, code: plan.code || "template_unsupported" },
            { status: 400 },
          );
        }
        send = await sendWhatsAppTemplate({
          accountId: account.id,
          toWaId: conv.wa_id,
          templateName: approvedTpl.name,
          languageCode: approvedTpl.language,
          components: plan.components,
          bodyPreview: storedBody,
          forceDemo: false,
        });
      } else if (fileAttachment && mime) {
        const dataUrl =
          (await resolveMediaDataUrl(account.id, attachmentUrl)) || attachmentUrl;
        attachmentUrl = dataUrl.startsWith("data:") ? attachmentUrl : attachmentUrl;
        send = await sendWhatsAppMedia({
          accountId: account.id,
          toWaId: conv.wa_id,
          attachmentUrl: dataUrl,
          attachmentType: mime,
          caption: textBody || null,
          fileName: attachmentFileNameFromUrl(attachmentUrl, "attachment"),
          forceDemo,
        });
      } else if (usesApprovedTemplate && approvedTpl && body.template_name) {
        // Inside window (or demo): prefer Graph template when agent selected a WA template.
        const plan = planWhatsAppTemplateSend({
          components: approvedTpl.components,
          bodyParams: normalizeTemplateBodyParams(body.template_variables),
          customerName: conv.customer_name,
          templateName: approvedTpl.name,
        });
        if (!plan.ok) {
          await sql(
            `update conversation_messages set delivery_status='failed', error_message=$3
             where id=$1 and account_id=$2`,
            [pending!.id, account.id, plan.error || plan.code || "template_unsupported"],
          );
          revalidatePath("/portal/inbox");
          return NextResponse.json(
            { ok: false, error: plan.error, code: plan.code || "template_unsupported" },
            { status: 400 },
          );
        }
        send = await sendWhatsAppTemplate({
          accountId: account.id,
          toWaId: conv.wa_id,
          templateName: approvedTpl.name,
          languageCode: approvedTpl.language,
          components: plan.components,
          bodyPreview: storedBody,
          forceDemo,
        });
      } else if (textBody) {
        send = await sendWhatsAppText({
          accountId: account.id,
          toWaId: conv.wa_id,
          body: textBody,
          forceDemo,
        });
      } else {
        send = await sendWhatsAppText({
          accountId: account.id,
          toWaId: conv.wa_id,
          body: textBody || attachmentUrl,
          forceDemo,
        });
      }
    } catch (e) {
      await sql(
        `update conversation_messages set delivery_status='failed', error_message=$3
         where id=$1 and account_id=$2`,
        [pending!.id, account.id, e instanceof Error ? e.message : "send_failed"],
      );
      revalidatePath("/portal/inbox");
      return NextResponse.json(
        { ok: false, error: e instanceof Error ? e.message : "send_failed" },
        { status: 500 },
      );
    }

    await sql(
      `update conversation_messages set
         delivery_status=$3,
         provider_message_id=$4,
         error_message=$5
       where id=$1 and account_id=$2`,
      [
        pending!.id,
        account.id,
        send.delivery_status,
        send.ok && "provider_message_id" in send ? send.provider_message_id : null,
        send.ok ? null : "error" in send ? send.error : null,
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
    await recordConversationAudit({
      accountId: account.id,
      conversationId: body.conversation_id,
      actorUserId: user.id,
      eventType: "reply",
      detail: {
        message_id: pending!.id,
        delivery_status: send.delivery_status,
        ok: send.ok,
      },
    });

    revalidatePath("/portal/inbox");
    return NextResponse.json({
      ok: send.ok,
      message_id: pending!.id,
      delivery_status: send.delivery_status,
      simulated: send.ok ? send.simulated : false,
      error: send.ok ? null : "error" in send ? send.error : null,
      care_window: gate.withinCareWindow,
    });
  } else {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  revalidatePath("/portal/inbox");
  return NextResponse.json({ ok: true });
}
