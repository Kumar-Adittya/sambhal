import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { MergeForm, type MergeSide } from "@/components/leads/merge-form";
import { MERGE_FIELDS } from "@/lib/leads/manage";
import { getLead, getLeadActivities } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { LEAD_STATUS_LABEL, sourceLabel } from "@/lib/ui-format";
import { formatDateTime, formatInr } from "@/lib/utils";
import type { Lead } from "@/lib/types";

function display(lead: Lead, field: (typeof MERGE_FIELDS)[number]): string {
  const v = (lead as unknown as Record<string, unknown>)[field];
  if (v == null || v === "") return "";
  switch (field) {
    case "status":
      return LEAD_STATUS_LABEL[String(v)] ?? String(v).replaceAll("_", " ");
    case "assigned_to_user_id":
      return lead.assignee_name || "Agent";
    case "listing_id":
      return lead.listing_title ? `${lead.property_code ? `${lead.property_code} · ` : ""}${lead.listing_title}` : "Linked property";
    case "budget_min":
    case "budget_max":
      return formatInr(Number(v));
    case "follow_up_at":
      return formatDateTime(String(v));
    case "source":
      return sourceLabel(String(v));
    default:
      return String(v);
  }
}

export default async function MergeLeadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const otherId = typeof sp.with === "string" ? sp.with : "";
  const { account } = await getDealerContext();
  const [a, b] = await Promise.all([getLead(account.id, id), otherId ? getLead(account.id, otherId) : null]);
  if (!a) notFound();

  const back = (
    <Link href={`/portal/leads/${id}`} className="text-sm text-muted-foreground hover:underline">
      ← Back to {a.name}
    </Link>
  );
  const problem =
    !b ? "Pick a possible duplicate from the lead page to merge." :
    a.id === b.id ? "A lead can't be merged with itself." :
    a.merged_into_id || b.merged_into_id ? "One of these leads was already merged." :
    a.archived_at && b.archived_at ? "Both leads are archived. Bring one back first." :
    null;
  if (problem || !b) {
    return (
      <div className="space-y-4">
        {back}
        <Card className="p-6 text-sm text-muted-foreground">{problem}</Card>
      </div>
    );
  }

  const [actA, actB] = await Promise.all([getLeadActivities(account.id, a.id), getLeadActivities(account.id, b.id)]);
  const side = (l: Lead, activityCount: number): MergeSide => ({
    id: l.id,
    name: l.name,
    created_at: formatDateTime(l.created_at),
    archived: Boolean(l.archived_at),
    activityCount,
    values: Object.fromEntries(MERGE_FIELDS.map((f) => [f, display(l, f)])),
  });

  return (
    <div className="space-y-6">
      <div>
        {back}
        <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight">Merge duplicate leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pick the record to keep, then choose which value to keep where they differ. Notes, visits, quotations, chats and
          other history from both leads end up on the kept lead. The other lead is archived, not deleted.
        </p>
      </div>
      <MergeForm a={side(a, actA.length)} b={side(b, actB.length)} />
    </div>
  );
}
