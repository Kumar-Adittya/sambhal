import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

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

  const existing = await sqlOne(`select id, status from leads where account_id=$1 and id=$2`, [
    account.id,
    id,
  ]);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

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
  }

  if (body.note) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'note',$3)`,
      [account.id, id, String(body.note)],
    );
  }

  if (body.follow_up_at) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'follow_up',$3,$4::jsonb)`,
      [
        account.id,
        id,
        `Follow-up reminder set for ${String(body.follow_up_at)}`,
        JSON.stringify({ follow_up_at: body.follow_up_at }),
      ],
    );
  }

  revalidatePath("/portal/leads");
  revalidatePath(`/portal/leads/${id}`);
  return NextResponse.json({ lead });
}
