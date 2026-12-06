import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getVoiceCampaign } from "@/lib/voice/campaigns";
import { CampaignActions } from "@/components/voice/campaign-actions";
import { formatPaise } from "@/lib/communications/money";

export default async function CallCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { account } = await getDealerContext();
  await ensureSeeded();
  const campaign = await getVoiceCampaign(account.id, id);
  if (!campaign) notFound();

  const [audience, recipients, agents, script] = await Promise.all([
    sqlOne<Record<string, unknown>>(
      `select * from voice_campaign_audiences where campaign_id = $1 order by created_at desc limit 1`,
      [id],
    ),
    sql<{ status: string; c: number }>(
      `select status, count(*)::int as c from voice_campaign_recipients
       where campaign_id = $1 group by status`,
      [id],
    ),
    sql<{ user_id: string; active: boolean }>(
      `select user_id, active from voice_agent_assignments where campaign_id = $1`,
      [id],
    ),
    campaign.script_id
      ? sqlOne(`select * from voice_scripts where id = $1 and account_id = $2`, [
          campaign.script_id,
          account.id,
        ])
      : Promise.resolve(null),
  ]);

  const summary = (campaign.audience_summary || {}) as Record<string, number>;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/portal/communication/call-campaigns"
            className="text-sm text-[var(--muted-foreground)] hover:underline"
          >
            ← Call Campaigns
          </Link>
          <h1 className="font-display text-3xl">{String(campaign.name)}</h1>
          <p className="text-[var(--muted-foreground)]">{String(campaign.description || "")}</p>
        </div>
        <div className="space-y-2 text-right">
          <Badge variant="outline">{String(campaign.status)}</Badge>
          <CampaignActions campaignId={id} status={String(campaign.status)} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Campaign</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Mode: {String(campaign.mode)}</p>
            <p>Provider: {String(campaign.provider_id || "mock")}</p>
            <p>Timezone: {String(campaign.timezone)}</p>
            <p>Est. cost: {formatPaise(Number(campaign.estimated_cost_paise || 0))}</p>
            <p>Actual cost: {formatPaise(Number(campaign.actual_cost_paise || 0))}</p>
            <p>Approved: {campaign.approved_at ? String(campaign.approved_at) : "No"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Audience</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Matched: {summary.matched ?? audience?.total_matched ?? 0}</p>
            <p>Eligible: {summary.eligible ?? audience?.total_eligible ?? 0}</p>
            <p>Excluded: {summary.excluded ?? audience?.total_excluded ?? 0}</p>
            <p>Duplicates: {summary.duplicates ?? audience?.total_duplicates ?? 0}</p>
            <div className="pt-2">
              {recipients.map((r) => (
                <p key={r.status}>
                  {r.status}: {r.c}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agents & script</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Strategy: {String(campaign.assignment_strategy)}</p>
            <p>Assigned agents: {agents.length}</p>
            {script ? (
              <div className="rounded border border-[var(--border)] p-2">
                <p className="font-medium">{String((script as { name: string }).name)}</p>
                <p className="text-[var(--muted-foreground)] line-clamp-3">
                  {String((script as { main_message: string }).main_message)}
                </p>
              </div>
            ) : (
              <p className="text-[var(--muted-foreground)]">No script attached</p>
            )}
            {String(campaign.mode) === "agent_assisted" ? (
              <Link
                href={`/portal/communication/call-queue?campaign_id=${id}`}
                className="inline-block text-[var(--primary)] underline"
              >
                Open agent queue
              </Link>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
