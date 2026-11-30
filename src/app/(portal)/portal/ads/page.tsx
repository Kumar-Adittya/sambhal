import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDealerContext } from "@/lib/session";
import { Target } from "lucide-react";

const ROADMAP = [
  {
    title: "Connect ad accounts",
    body: "Link Meta Business and Google Ads under your dealer tenancy.",
  },
  {
    title: "Target inventory",
    body: "Promote listings from Inventory with budget and locality controls.",
  },
  {
    title: "Attribute leads",
    body: "Send ad enquiries into Leads CRM with campaign source tags.",
  },
] as const;

export default async function AdsManagerPage() {
  await getDealerContext();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Ads manager</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            Run Meta and Google property ads from Sambhal, with spend, lead attribution, and
            inventory targeting tied to your dealer account.
          </p>
        </div>
        <Badge tone="warning">Coming soon</Badge>
      </div>

      <Card>
        <CardHeader className="flex-row items-start gap-3 space-y-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-soft-foreground">
            <Target className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 space-y-1">
            <CardTitle>Ads workspace is on the roadmap</CardTitle>
            <CardDescription>
              This page is reserved so dealers can find Ads manager in the sidebar today. Live
              campaign creation and Meta Ads API wiring are intentionally not enabled yet.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 sm:grid-cols-3">
            {ROADMAP.map((item) => (
              <li
                key={item.title}
                className="rounded-lg border border-border bg-muted/40 px-4 py-3"
              >
                <p className="text-sm font-medium text-card-foreground">{item.title}</p>
                <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
