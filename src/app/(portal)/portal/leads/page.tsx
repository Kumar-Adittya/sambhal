import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getLeads } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime, formatInr } from "@/lib/utils";
import type { LeadStatus, ScoreLabel } from "@/lib/types";

const STATUSES: Array<LeadStatus | "all"> = [
  "all",
  "new",
  "contacted",
  "interested",
  "qualified",
  "site_visit_scheduled",
  "negotiation",
  "quotation_sent",
  "converted",
  "lost",
];

const SCORES: Array<ScoreLabel | "all"> = ["all", "hot", "warm", "cold"];

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; score?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status && sp.status !== "all" ? sp.status : undefined;
  const score = sp.score && sp.score !== "all" ? sp.score : undefined;
  const { account } = await getDealerContext();
  const leads = await getLeads(account.id, { status, score });

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Leads CRM</h1>
        <p className="text-sm text-[var(--muted)]">{leads.length} leads in pipeline</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/portal/leads?status=${s}${score ? `&score=${score}` : ""}`}
            className={`rounded-md px-3 py-1 text-xs ${
              (status || "all") === s
                ? "bg-[var(--brand)] text-white"
                : "border border-[var(--line)] bg-white"
            }`}
          >
            {s.replaceAll("_", " ")}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {SCORES.map((s) => (
          <Link
            key={s}
            href={`/portal/leads?score=${s}${status ? `&status=${status}` : ""}`}
            className={`rounded-md px-3 py-1 text-xs ${
              (score || "all") === s
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--line)] bg-white"
            }`}
          >
            {s}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Budget</th>
                  <th>Source</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="font-medium">{l.name}</div>
                      <div className="text-xs text-[var(--muted)]">{l.mobile}</div>
                    </td>
                    <td>
                      <Badge tone={l.score_label}>
                        {l.score_label} · {l.score}
                      </Badge>
                    </td>
                    <td className="capitalize">{l.status.replaceAll("_", " ")}</td>
                    <td>
                      {l.budget_max ? formatInr(Number(l.budget_max)) : "—"}
                    </td>
                    <td>{l.source}</td>
                    <td>{formatDateTime(l.created_at)}</td>
                    <td>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/portal/leads/${l.id}`}>Open</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
