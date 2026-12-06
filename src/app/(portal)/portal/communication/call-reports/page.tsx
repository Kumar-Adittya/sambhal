import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDealerContext } from "@/lib/session";
import { getVoiceAnalytics } from "@/lib/voice/analytics";
import { formatPaise } from "@/lib/communications/money";

export default async function CallReportsPage() {
  const { account } = await getDealerContext();
  const analytics = await getVoiceAnalytics(account.id);

  if (!analytics.allowed) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Call Reports</h1>
        <p className="text-[var(--muted-foreground)]">{analytics.reason}</p>
      </div>
    );
  }

  const s = analytics.summary;
  const answerRate = s.initiated ? Math.round((s.answered / s.initiated) * 100) : 0;
  const completionRate = s.initiated ? Math.round((s.completed / s.initiated) * 100) : 0;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Call Reports</h1>
          <p className="text-[var(--muted-foreground)]">
            Live metrics from voice_calls and webhook events.
          </p>
        </div>
        <Link
          href="/api/voice/analytics?format=csv"
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
        >
          Export CSV
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Initiated", s.initiated],
          ["Answered", s.answered],
          ["Answer rate", `${answerRate}%`],
          ["Completion rate", `${completionRate}%`],
          ["Busy", s.busy],
          ["No answer", s.no_answer],
          ["Failed", s.failed],
          ["Avg duration (s)", Math.round(s.avg_duration)],
          ["Connected seconds", s.total_connected],
          ["Campaign cost", formatPaise(Number(s.total_cost))],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[var(--muted-foreground)]">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Calls over time</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {analytics.byDay.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">No data</p>
            ) : (
              analytics.byDay.map((d) => (
                <div key={d.day} className="flex justify-between">
                  <span>{d.day}</span>
                  <span>
                    {d.calls} calls · {d.answered} answered
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Outcomes & agents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="mb-1 font-medium">Dispositions</p>
              {analytics.outcomes.length === 0 ? (
                <p className="text-[var(--muted-foreground)]">None yet</p>
              ) : (
                analytics.outcomes.map((o) => (
                  <div key={o.disposition} className="flex justify-between">
                    <span>{o.disposition}</span>
                    <span>{o.count}</span>
                  </div>
                ))
              )}
            </div>
            <div>
              <p className="mb-1 font-medium">Agent performance</p>
              {analytics.byAgent.length === 0 ? (
                <p className="text-[var(--muted-foreground)]">None yet</p>
              ) : (
                analytics.byAgent.map((a) => (
                  <div key={String(a.agent_user_id)} className="flex justify-between">
                    <span className="truncate">{a.agent_user_id || "unassigned"}</span>
                    <span>
                      {a.calls} / {a.answered} ans
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
