import { ensureSeeded, sql } from "@/lib/db";

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function campaignReportCsv(accountId: string, campaignId?: string) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let campaignClause = "";
  if (campaignId) {
    params.push(campaignId);
    campaignClause = ` and m.campaign_id = $2`;
  }
  const rows = await sql<Record<string, unknown>>(
    `select m.id, m.campaign_id, m.channel, m.status, m.simulated, m.cost_paise,
            m.provider, m.provider_message_id, m.open_count, m.click_count,
            m.error_detail, m.created_at, a.name, a.phone, a.email, a.skip_reason
     from campaign_messages m
     left join campaign_audience a on a.id = m.audience_id
     where m.account_id = $1${campaignClause}
     order by m.created_at desc
     limit 10000`,
    params,
  );
  const header = [
    "message_id",
    "campaign_id",
    "channel",
    "status",
    "simulated",
    "cost_paise",
    "provider",
    "provider_message_id",
    "open_count",
    "click_count",
    "error_detail",
    "name",
    "phone",
    "email",
    "created_at",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(header.map((key) => csvCell(row[key === "message_id" ? "id" : key])).join(","));
  }
  return lines.join("\n");
}
