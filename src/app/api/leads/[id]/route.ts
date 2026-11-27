import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;

  const existing = await sqlOne(`select id, status from leads where account_id=$1 and id=$2`, [
    account.id,
    id,
  ]);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const lead = await sqlOne(
    `update leads set
      status = coalesce($3, status),
      priority = coalesce($4, priority),
      follow_up_at = coalesce($5, follow_up_at),
      message = coalesce($6, message),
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
    ],
  );

  if (body.status && body.status !== (existing as { status: string }).status) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'status_change',$3)`,
      [account.id, id, `Status changed to ${String(body.status)}`],
    );
  }

  if (body.note) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'note',$3)`,
      [account.id, id, String(body.note)],
    );
  }

  revalidatePath("/portal/leads");
  revalidatePath(`/portal/leads/${id}`);
  return NextResponse.json({ lead });
}
