import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDealerContext } from "@/lib/session";
import { Target } from "lucide-react";

export default async function AdsManagerPage() {
  await getDealerContext();

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Ads Manager</h1>
          <p className="mt-1 max-w-2xl text-[var(--muted-foreground)]">
            Run Meta and Google property ads from Sambhal, with spend, lead attribution, and
            inventory targeting tied to your dealer account.
          </p>
        </div>
        <Badge tone="warning">Coming soon</Badge>
      </div>

      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-soft text-brand-soft-foreground">
            <Target className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <CardTitle>Ads workspace is on the roadmap</CardTitle>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              This page is reserved so dealers can find Ads Manager in the sidebar today. Live
              campaign creation and Meta Ads API wiring are intentionally not enabled yet.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 text-sm text-[var(--foreground)] sm:grid-cols-3">
            <li className="rounded-lg border border-[var(--border)] px-4 py-3">
              <p className="font-medium">Connect ad accounts</p>
              <p className="mt-1 text-[var(--muted-foreground)]">
                Link Meta Business and Google Ads under your dealer tenancy.
              </p>
            </li>
            <li className="rounded-lg border border-[var(--border)] px-4 py-3">
              <p className="font-medium">Target inventory</p>
              <p className="mt-1 text-[var(--muted-foreground)]">
                Promote listings from Inventory with budget and locality controls.
              </p>
            </li>
            <li className="rounded-lg border border-[var(--border)] px-4 py-3">
              <p className="font-medium">Attribute leads</p>
              <p className="mt-1 text-[var(--muted-foreground)]">
                Send ad enquiries into Leads CRM with campaign source tags.
              </p>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
