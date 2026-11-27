import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;

  if (body.profile && typeof body.profile === "object") {
    const p = body.profile as Record<string, unknown>;
    await sql(
      `update dealer_profiles set
        business_name = coalesce($2, business_name),
        owner_name = coalesce($3, owner_name),
        mobile = coalesce($4, mobile),
        whatsapp_number = coalesce($5, whatsapp_number),
        email = coalesce($6, email),
        business_address = coalesce($7, business_address),
        city = coalesce($8, city),
        description = coalesce($9, description),
        maps_url = coalesce($10, maps_url),
        updated_at = now()
       where account_id=$1`,
      [
        account.id,
        p.business_name ?? null,
        p.owner_name ?? null,
        p.mobile ?? null,
        p.whatsapp_number ?? null,
        p.email ?? null,
        p.business_address ?? null,
        p.city ?? null,
        p.description ?? null,
        p.maps_url ?? null,
      ],
    );
  }

  if (body.wa && typeof body.wa === "object") {
    const w = body.wa as Record<string, unknown>;
    await sql(
      `update account_wa set
        display_number = coalesce($2, display_number),
        welcome_message = coalesce($3, welcome_message),
        auto_replies = coalesce($4, auto_replies),
        lead_qualification = coalesce($5, lead_qualification),
        appointment_booking = coalesce($6, appointment_booking),
        callback_management = coalesce($7, callback_management),
        quotation_automation = coalesce($8, quotation_automation),
        human_handover_pause_minutes = coalesce($9, human_handover_pause_minutes),
        updated_at = now()
       where account_id=$1`,
      [
        account.id,
        w.display_number ?? null,
        w.welcome_message ?? null,
        typeof w.auto_replies === "boolean" ? w.auto_replies : null,
        typeof w.lead_qualification === "boolean" ? w.lead_qualification : null,
        typeof w.appointment_booking === "boolean" ? w.appointment_booking : null,
        typeof w.callback_management === "boolean" ? w.callback_management : null,
        typeof w.quotation_automation === "boolean" ? w.quotation_automation : null,
        w.human_handover_pause_minutes != null ? Number(w.human_handover_pause_minutes) : null,
      ],
    );
    if (typeof w.access_token === "string" && w.access_token.length > 0) {
      const hint = `${w.access_token.slice(0, 4)}…${w.access_token.slice(-4)}`;
      await sql(
        `insert into wa_credentials (account_id, access_token_encrypted, token_hint)
         values ($1,$2,$3)
         on conflict (account_id) do update set
           access_token_encrypted = excluded.access_token_encrypted,
           token_hint = excluded.token_hint,
           updated_at = now()`,
        [account.id, `enc:${Buffer.from(w.access_token).toString("base64")}`, hint],
      );
    }
  }

  if (body.notifications && typeof body.notifications === "object") {
    const n = body.notifications as Record<string, unknown>;
    await sql(
      `insert into notification_preferences (
        account_id, email_leads, whatsapp_leads, visit_reminders, callback_reminders, quotation_alerts
      ) values ($1,$2,$3,$4,$5,$6)
      on conflict (account_id) do update set
        email_leads = coalesce(excluded.email_leads, notification_preferences.email_leads),
        whatsapp_leads = coalesce(excluded.whatsapp_leads, notification_preferences.whatsapp_leads),
        visit_reminders = coalesce(excluded.visit_reminders, notification_preferences.visit_reminders),
        callback_reminders = coalesce(excluded.callback_reminders, notification_preferences.callback_reminders),
        quotation_alerts = coalesce(excluded.quotation_alerts, notification_preferences.quotation_alerts)`,
      [
        account.id,
        typeof n.email_leads === "boolean" ? n.email_leads : true,
        typeof n.whatsapp_leads === "boolean" ? n.whatsapp_leads : true,
        typeof n.visit_reminders === "boolean" ? n.visit_reminders : true,
        typeof n.callback_reminders === "boolean" ? n.callback_reminders : true,
        typeof n.quotation_alerts === "boolean" ? n.quotation_alerts : true,
      ],
    );
  }

  if (Array.isArray(body.scoring_rules)) {
    for (const rule of body.scoring_rules as Array<Record<string, unknown>>) {
      if (!rule.rule_key) continue;
      await sql(
        `update lead_scoring_rules set
          points = coalesce($3, points),
          enabled = coalesce($4, enabled),
          label = coalesce($5, label)
         where account_id=$1 and rule_key=$2`,
        [
          account.id,
          String(rule.rule_key),
          rule.points != null ? Number(rule.points) : null,
          typeof rule.enabled === "boolean" ? rule.enabled : null,
          rule.label ?? null,
        ],
      );
    }
  }

  revalidatePath("/portal/settings");
  return NextResponse.json({ ok: true });
}

export async function GET() {
  await ensureSeeded();
  const { account, profile } = await getDealerContext();
  const [wa, creds, notifications, scoring] = await Promise.all([
    sqlOne(
      `select connection_status, display_number, welcome_message, auto_replies,
              lead_qualification, appointment_booking, callback_management,
              quotation_automation, human_handover_pause_minutes
       from account_wa where account_id=$1`,
      [account.id],
    ),
    sqlOne<{ token_hint: string | null }>(
      `select token_hint from wa_credentials where account_id=$1`,
      [account.id],
    ),
    sqlOne(`select * from notification_preferences where account_id=$1`, [account.id]),
    sql(`select rule_key, label, points, enabled from lead_scoring_rules where account_id=$1 order by points desc`, [
      account.id,
    ]),
  ]);

  return NextResponse.json({
    profile,
    wa: { ...(wa || {}), token_hint: creds?.token_hint ?? null },
    notifications,
    scoring_rules: scoring,
  });
}
