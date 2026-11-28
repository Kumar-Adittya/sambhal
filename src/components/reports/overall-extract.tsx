"use client";

import { Button } from "@/components/ui/button";

export function OverallExtract({ from, to }: { from?: string; to?: string }) {
  const qs = new URLSearchParams({ type: "overall", format: "csv" });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const csv = `/api/reports/export?${qs.toString()}`;
  const xlsx = `/api/reports/export?${new URLSearchParams({
    type: "overall",
    format: "xlsx",
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }).toString()}`;

  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm">
        <a href={csv}>Extract overall CSV</a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={xlsx}>Extract overall Excel</a>
      </Button>
    </div>
  );
}
