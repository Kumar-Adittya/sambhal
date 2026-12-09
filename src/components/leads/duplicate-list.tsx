import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from "@/lib/ui-format";
import { cn } from "@/lib/utils";

export type DuplicateItem = {
  id: string;
  name: string;
  mobile: string;
  email: string | null;
  status: string;
  assignee_name: string | null;
  archived_at: string | null;
  reasons: ("phone" | "email" | "external_id")[];
};

const REASON: Record<string, string> = {
  phone: "Same phone",
  email: "Same email",
  external_id: "Same portal ID",
};

export function DuplicateList({
  items,
  className,
  mergeFromId,
}: {
  items: DuplicateItem[];
  className?: string;
  /** When set, each row gets a "Review and merge" link with this lead. */
  mergeFromId?: string;
}) {
  return (
    <ul className={cn("divide-y divide-border rounded-md border border-border bg-card", className)}>
      {items.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
          <Link href={`/portal/leads/${d.id}`} className="font-medium hover:underline" target={mergeFromId ? undefined : "_blank"}>
            {d.name}
          </Link>
          <span className="tabular text-muted-foreground">{d.mobile}</span>
          <Badge tone={LEAD_STATUS_TONE[d.status] ?? "default"}>{LEAD_STATUS_LABEL[d.status] ?? d.status}</Badge>
          {d.archived_at ? <Badge>Archived</Badge> : null}
          <span className="text-xs text-muted-foreground">
            {d.reasons.map((r) => REASON[r]).join(" · ")}
            {d.assignee_name ? ` · ${d.assignee_name}` : ""}
          </span>
          {mergeFromId ? (
            <Link
              href={`/portal/leads/${mergeFromId}/merge?with=${d.id}`}
              className="ml-auto text-sm font-medium text-primary hover:underline"
            >
              Review and merge
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
