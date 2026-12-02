import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { sendTemplateMock } from "@/lib/whatsapp";

function verifySignature(request: Request) {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secret) return true; // demo mode
  const header = request.headers.get("x-sambhal-signature");
  return header === secret;
}

export async function GET(request: Request) {
  await ensureSeeded();
  if (!verifySignature(request)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  if (action === "due_visits") {
    const rows = await sql(
      `select id, account_id, customer_name, customer_phone, scheduled_at
       from visits
       where status = 'scheduled'
         and scheduled_at between now() and now() + interval '2 hours'`,
    );
    return NextResponse.json({ rows });
  }

  if (action === "due_callbacks") {
    const rows = await sql(
      `select id, account_id, customer_name, phone, preferred_at
       from callback_requests
       where status = 'pending'
         and preferred_at is not null
         and preferred_at between now() - interval '30 minutes' and now() + interval '30 minutes'`,
    );
    return NextResponse.json({ rows });
  }

  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  await ensureSeeded();
  if (!verifySignature(request)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  const body = await request.json();
  const accountId = body.account_id as string | undefined;

  if (body.action === "welcome" && accountId && body.wa_id) {
    await sendTemplateMock({
      accountId,
      waId: body.wa_id,
      templateName: body.template || "welcome_qualify",
      body: "Welcome to Sambhaal",
    });
  }

  if (body.action === "visit_reminder" && body.visit_id) {
    const visit = await sqlOne<{ account_id: string; customer_phone: string }>(
      `select account_id, customer_phone from visits where id = $1`,
      [body.visit_id],
    );
    if (visit) {
      await sendTemplateMock({
        accountId: visit.account_id,
        waId: visit.customer_phone,
        templateName: "visit_reminder",
        body: "Site visit reminder",
      });
    }
  }

  if (body.action === "quotation_nudge" && body.quotation_id) {
    await sql(
      `insert into automation_execution_logs (account_id, status, detail)
       values ($1,'ok',$2)`,
      [accountId || null, `Quotation nudge for ${body.quotation_id}`],
    );
  }

  if (body.action === "callback_reminder" && body.callback_id) {
    await sql(
      `insert into alerts_sent (account_id, alert_key, channel)
       values ($1,$2,'dealer_whatsapp')`,
      [accountId || null, `callback:${body.callback_id}`],
    );
  }

  await sql(
    `insert into automation_execution_logs (account_id, status, detail)
     values ($1,'received',$2)`,
    [accountId || null, JSON.stringify({ action: body.action })],
  );

  return NextResponse.json({ ok: true });
}
