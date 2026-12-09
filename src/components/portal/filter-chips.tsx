import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Quick-view chips used above portal lists (lead stages, property status, whose follow-ups…).
 * One look everywhere: quiet text when idle, soft brand fill when selected, optional count.
 * They are links, so the selected view lives in the URL and works with back/forward.
 */
export function FilterChip({
  href,
  active,
  count,
  icon,
  scroll,
  children,
}: {
  href: string;
  /** Pass false to keep the scroll position (Next.js Link `scroll`). */
  scroll?: boolean;
  active: boolean;
  count?: number;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={scroll}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-brand-soft font-medium text-brand-soft-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {icon}
      {children}
      {count != null ? (
        <span className={cn("tabular text-xs", active ? "text-brand-soft-foreground" : "text-muted-foreground")}>
          {count}
        </span>
      ) : null}
    </Link>
  );
}

/** A labelled, horizontally scrollable row of FilterChips. */
export function FilterChipGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 py-0.5", className)}>
      {children}
    </nav>
  );
}
