import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import {
  getFollowUpRecommendations,
  groupFollowUps,
  type FollowUpBucket,
} from "@/lib/leads/followup-recommendations";
import Link from "next/link";
import { formatDateTime } from "@/lib/utils";

const LABELS: Record<FollowUpBucket, string> = {
  overdue: "Overdue follow-ups",
  todays_callbacks: "Today's callbacks",
  uncontacted: "Uncontacted enquiries",
  hot_inactive: "Hot leads without activity",
  awaiting_customer: "Awaiting customer response",
  upcoming_visits: "Upcoming site visits",
  pending: "Pending follow-ups",
};

export default async function FollowUpsPage() {
  const { account } = await getDealerContext();
  const items = await getFollowUpRecommendations(account.id);
  const groups = groupFollowUps(items);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Smart follow-ups</h1>
        <p className="text-[var(--muted-foreground)]">
          Priority from real CRM activity and engagement — not fabricated AI scores.{" "}
          {items.length} recommendations.
        </p>
      </div>

      <div className="grid gap-4">
        {(Object.keys(LABELS) as FollowUpBucket[]).map((bucket) => {
          const rows = groups[bucket];
          if (!rows.length) return null;
          return (
            <Card key={bucket}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>{LABELS[bucket]}</CardTitle>
                <Badge>{rows.length}</Badge>
              </CardHeader>
              <CardContent className="space-y-2">
                {rows.slice(0, 20).map((r) => (
                  <div
                    key={`${r.lead_id}-${r.bucket}-${r.reason}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        <Link
                          href={`/portal/leads/${r.lead_id}`}
                          className="text-[var(--primary)] hover:underline"
                        >
                          {r.name || r.mobile || r.lead_id}
                        </Link>
                        {r.score_label ? (
                          <span className="ml-2 text-xs capitalize text-[var(--muted-foreground)]">
                            {r.score_label}
                            {r.score != null ? ` · ${r.score}` : ""}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">{r.reason}</p>
                      {r.next_follow_up_at && (
                        <p className="text-[10px] text-[var(--muted-foreground)]">
                          Due {formatDateTime(r.next_follow_up_at)}
                        </p>
                      )}
                    </div>
                    <Badge tone={r.priority >= 60 ? "hot" : "warning"}>P{r.priority}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
        {items.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-[var(--muted-foreground)]">
              No follow-up recommendations right now.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
