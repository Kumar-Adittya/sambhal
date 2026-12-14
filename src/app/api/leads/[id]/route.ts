import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { parseVisitTime, scheduleLeadVisit } from "@/lib/visit-scheduling";
import { onVisitScheduled } from "@/lib/whatsapp/visits";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;

  const existing = await sqlOne<{ id: string; status: string; follow_up_at: string | null }>(
    `select id, status, follow_up_at::text as follow_up_at from leads where account_id=$1 and id=$2`,
    [account.id, id],
  );
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Moving a lead to "site visit scheduled" books a real visit, so it needs a time.
  // A time can also be sent on its own to reschedule while the status stays put.
  const prevStatus = (existing as { status: string }).status;
  const enteringVisit =
    body.status === "site_visit_scheduled" && prevStatus !== "site_visit_scheduled";
  const visitAt = body.visit_at ? parseVisitTime(body.visit_at) : null;
  if (body.visit_at && !visitAt) {
    return NextResponse.json({ error: "invalid_visit_time" }, { status: 400 });
  }
  if (enteringVisit && !visitAt) {
    return NextResponse.json({ error: "visit_time_required" }, { status: 400 });
  }

  let assignedTo: string | null | undefined = undefined;
  if ("assigned_to_user_id" in body) {
    const raw = body.assigned_to_user_id;
    if (raw === null || raw === "") {
      assignedTo = null;
    } else {
      const agent = await sqlOne<{ id: string }>(
        `select id from portal_users where id=$1 and account_id=$2 and active=true`,
        [String(raw), account.id],
      );
      if (!agent) {
        return NextResponse.json({ error: "invalid_assignee" }, { status: 400 });
      }
      assignedTo = agent.id;
    }
  }

  const before = await sqlOne<{ assigned_to_user_id: string | null }>(
    `select assigned_to_user_id from leads where account_id=$1 and id=$2`,
    [account.id, id],
  );

  const lead = await sqlOne(
    `update leads set
      status = coalesce($3, status),
      priority = coalesce($4, priority),
      follow_up_at = coalesce($5, follow_up_at),
      message = coalesce($6, message),
      assigned_to_user_id = case when $7::boolean then $8::uuid else assigned_to_user_id end,
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      id,
      body.status ?? null,
      body.priority ?? null,
      body.follow_up_at ?? null,
      body.message ?? null,
      assignedTo !== undefined,
      assignedTo ?? null,
    ],
  );

  if (body.status && body.status !== (existing as { status: string }).status) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'status_change',$3)`,
      [account.id, id, `Status changed to ${String(body.status)}`],
    );
  }

  if (assignedTo !== undefined && assignedTo !== before?.assigned_to_user_id) {
    const agent = assignedTo
      ? await sqlOne<{ name: string }>(
          `select name from portal_users where id=$1 and account_id=$2`,
          [assignedTo, account.id],
        )
      : null;
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'assignment',$3,$4::jsonb)`,
      [
        account.id,
        id,
        assignedTo ? `Manually assigned to ${agent?.name || "agent"}` : "Assignment cleared",
        JSON.stringify({ assigned_to_user_id: assignedTo, strategy: "manual" }),
      ],
    );
    if (assignedTo) {
      try {
        const { notifyLeadAssigned } = await import("@/lib/notifications");
        const leadName =
          lead && typeof lead === "object" && "name" in lead
            ? String((lead as { name?: string }).name || "")
            : null;
        await notifyLeadAssigned({
          accountId: account.id,
          userId: assignedTo,
          leadId: id,
          leadName,
        });
      } catch {
        /* ignore */
      }
    }
  }

  if (visitAt) {
    const leadRow = lead as { assigned_to_user_id?: string | null } | null;
    const visit = await scheduleLeadVisit({
      accountId: account.id,
      leadId: id,
      scheduledAt: visitAt,
      listingId: body.visit_listing_id ? String(body.visit_listing_id) : null,
      // Lead owner first; otherwise the agent booking it.
      agentId: leadRow?.assigned_to_user_id ?? _apiCtx.user.id ?? null,
    });
    if (visit) {
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
         values ($1,$2,'site_visit_scheduled',$3,$4::jsonb)`,
        [
          account.id,
          id,
          `${visit.created ? "Site visit scheduled" : "Site visit rescheduled"} for ${formatDateTime(visitAt)}`,
          JSON.stringify({ visit_id: visit.id, scheduled_at: visitAt }),
        ],
      );
      await onVisitScheduled({ accountId: account.id, visitId: visit.id, demo: account.is_demo });
    }
  }

  if (body.note) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'note',$3)`,
      [account.id, id, String(body.note)],
    );
  }

  // Only log when the reminder actually changes — status saves re-submit the same value.
  if (body.follow_up_at) {
    const nextFollow = String(body.follow_up_at);
    const prevMs = existing.follow_up_at ? Date.parse(existing.follow_up_at) : NaN;
    const nextMs = Date.parse(nextFollow);
    const unchanged =
      Number.isFinite(prevMs) && Number.isFinite(nextMs) && Math.abs(prevMs - nextMs) < 1000;
    if (!unchanged) {
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
         values ($1,$2,'follow_up',$3,$4::jsonb)`,
        [
          account.id,
          id,
          `Follow-up reminder set for ${formatDateTime(nextFollow)}`,
          JSON.stringify({ follow_up_at: nextFollow }),
        ],
      );
    }
  }

  revalidatePath("/portal/leads");
  revalidatePath(`/portal/leads/${id}`);
  if (visitAt) {
    revalidatePath("/portal/visits");
    revalidatePath("/portal");
  }
  return NextResponse.json({ lead });
}

/**
 * Permanently delete an archived lead. Body: { confirm_name } must equal the lead's name.
 * Notes/activity go with it; visits, quotations, chats and consent records stay, unlinked.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const { deleteArchivedLead } = await import("@/lib/leads/manage");
  const result = await deleteArchivedLead({
    accountId: _apiCtx.account.id,
    leadId: id,
    confirmName: String(body.confirm_name || ""),
    actor: { id: _apiCtx.user.id, name: _apiCtx.user.name },
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  revalidatePath("/portal/leads");
  return NextResponse.json({ ok: true, impact: result.impact });
}
