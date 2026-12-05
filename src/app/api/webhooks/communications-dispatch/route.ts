import { NextResponse } from "next/server";
import { dispatchDueCampaigns } from "@/lib/communications/dispatch";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { reclaimInterruptedMessageSends } from "@/lib/communications/reclaim";
import { ensureSeeded } from "@/lib/db";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";
import { sql } from "@/lib/db";

export async function POST(request: Request) {
  await ensureSeeded();
  if (
    !webhookSecretMatches(
      process.env.COMM_DISPATCH_SECRET,
      request.headers.get("x-sambhal-webhook-secret"),
    )
  ) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  const reclaimed = await reclaimInterruptedMessageSends();
  const results = await dispatchDueCampaigns();
  const whatsappAccounts = await sql<{ account_id: string }>(
    `select distinct account_id
     from marketing_campaigns
     where channel = 'whatsapp'
       and status in ('scheduled', 'sending')
       and (scheduled_at is null or scheduled_at <= now())
     limit 20`,
  );
  const whatsapp = [];
  for (const row of whatsappAccounts) {
    whatsapp.push({
      accountId: row.account_id,
      ...(await processWhatsAppCampaignQueue({ accountId: row.account_id, limit: 20 })),
    });
  }
  return NextResponse.json({ reclaimed, results, whatsapp });
}
