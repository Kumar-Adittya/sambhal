import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { initials } from "@/lib/ui-format";

export function PersonCell({ name, meta, href }: { name: string; meta?: string | null; href?: string }) {
  const body = (
    <>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
        {initials(name)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-foreground">{name}</span>
        {meta ? <span className="block truncate text-xs text-muted-foreground">{meta}</span> : null}
      </span>
    </>
  );
  return href ? (
    <Link href={href} className="flex min-w-0 items-center gap-3 hover:underline-offset-2">
      {body}
    </Link>
  ) : (
    <span className="flex min-w-0 items-center gap-3">{body}</span>
  );
}

export function TemperatureBadge({ label }: { label: string }) {
  return <Badge tone={label}>{label.charAt(0).toUpperCase() + label.slice(1)}</Badge>;
}

export function ScoreBar({ score, label }: { score: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-2" style={{ color: `var(--${label}, var(--primary))` }}>
      <span className="h-1 w-12 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-current" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
      </span>
      <span className="tabular text-foreground">{score}</span>
    </span>
  );
}
