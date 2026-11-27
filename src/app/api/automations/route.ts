import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { getAutomationLogs, getAutomationRules } from "@/lib/queries";

export async function GET() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const [rules, logs] = await Promise.all([
    getAutomationRules(account.id),
    getAutomationLogs(account.id),
  ]);
  return NextResponse.json({ rules, logs });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as {
    id?: string;
    enabled?: boolean;
    name?: string;
    wait_hours?: number;
    template_name?: string;
  };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const rule = await sqlOne(
    `update automation_rules set
      enabled = coalesce($3, enabled),
      name = coalesce($4, name),
      wait_hours = coalesce($5, wait_hours),
      template_name = coalesce($6, template_name)
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      typeof body.enabled === "boolean" ? body.enabled : null,
      body.name ?? null,
      body.wait_hours != null ? Number(body.wait_hours) : null,
      body.template_name ?? null,
    ],
  );

  revalidatePath("/portal/automations");
  return NextResponse.json({ rule });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;
  const rule = await sqlOne(
    `insert into automation_rules (account_id, name, trigger_key, wait_hours, template_name, enabled)
     values ($1,$2,$3,$4,$5,coalesce($6,true))
     returning *`,
    [
      account.id,
      String(body.name || "New rule"),
      String(body.trigger_key || "lead_created"),
      Number(body.wait_hours || 24),
      body.template_name ?? null,
      body.enabled !== false,
    ],
  );
  revalidatePath("/portal/automations");
  return NextResponse.json({ rule }, { status: 201 });
}
