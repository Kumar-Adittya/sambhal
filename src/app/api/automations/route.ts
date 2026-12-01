import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  getAutomationTemplate,
  STANDARD_AUTOMATION_TEMPLATES,
} from "@/lib/automation-templates";
import { ensureStandardAutomationRules } from "@/lib/automation-install";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getAutomationLogs, getAutomationRules } from "@/lib/queries";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  await ensureStandardAutomationRules(account.id);
  const [rules, logs] = await Promise.all([
    getAutomationRules(account.id),
    getAutomationLogs(account.id),
  ]);
  return NextResponse.json({
    rules,
    logs,
    templates: STANDARD_AUTOMATION_TEMPLATES,
  });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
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
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "install_standards") {
    await ensureStandardAutomationRules(account.id);
    revalidatePath("/portal/automations");
    return NextResponse.json({ ok: true });
  }

  const templateKey = body.template_key ? String(body.template_key) : "";
  const template = templateKey ? getAutomationTemplate(templateKey) : null;

  if (template) {
    const existing = await sqlOne(
      `select * from automation_rules where account_id=$1 and template_key=$2`,
      [account.id, template.key],
    );
    if (existing) {
      return NextResponse.json(
        { error: "This standard rule is already in your list", rule: existing },
        { status: 409 },
      );
    }

    const rule = await sqlOne(
      `insert into automation_rules
       (account_id, name, trigger_key, wait_hours, template_name, max_attempts, stop_on,
        enabled, template_key, category, description, channel, config)
       values ($1,$2,$3,$4,$5,$6,$7::text[],true,$8,$9,$10,$11,$12::jsonb)
       returning *`,
      [
        account.id,
        template.name,
        template.trigger_key,
        Number(body.wait_hours ?? template.wait_hours),
        template.template_name,
        template.max_attempts,
        `{${template.stop_on.join(",")}}`,
        template.key,
        template.category,
        template.description,
        template.channel,
        JSON.stringify({
          when_it_runs: template.when_it_runs,
          what_it_does: template.what_it_does,
          sample_message: template.sample_message,
          explanation_steps: template.explanation_steps,
        }),
      ],
    );
    revalidatePath("/portal/automations");
    return NextResponse.json({ rule }, { status: 201 });
  }

  const rule = await sqlOne(
    `insert into automation_rules
     (account_id, name, trigger_key, wait_hours, template_name, enabled, category, description, channel)
     values ($1,$2,$3,$4,$5,coalesce($6,true),$7,$8,$9)
     returning *`,
    [
      account.id,
      String(body.name || "Custom rule"),
      String(body.trigger_key || "lead_created"),
      Number(body.wait_hours || 24),
      body.template_name ?? null,
      body.enabled !== false,
      String(body.category || "general"),
      body.description ?? null,
      String(body.channel || "whatsapp"),
    ],
  );
  revalidatePath("/portal/automations");
  return NextResponse.json({ rule }, { status: 201 });
}
