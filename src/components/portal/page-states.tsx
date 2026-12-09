import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

type IconType = ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;

const TONE = {
  muted: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  danger: "bg-destructive-soft text-destructive",
} as const;

/**
 * Empty / all-done / error message used across portal pages.
 * - `size="page"`: the whole list is empty (own card, generous padding).
 * - `size="section"`: inside an existing card or table (compact, no card of its own).
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  actions,
  tone = "muted",
  size = "page",
  headingLevel = 2,
  className,
}: {
  icon?: IconType;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: keyof typeof TONE;
  size?: "page" | "section";
  headingLevel?: 1 | 2 | 3 | 4;
  className?: string;
}) {
  const page = size === "page";
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3" | "h4";
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        page ? "rounded-lg border border-border bg-card px-6 py-12 shadow-xs" : "px-5 py-8",
        className,
      )}
    >
      {Icon ? (
        <span
          className={cn("grid shrink-0 place-items-center rounded-full", page ? "h-12 w-12" : "h-9 w-9", TONE[tone])}
          aria-hidden
        >
          <Icon className={page ? "h-5 w-5" : "h-4 w-4"} strokeWidth={1.75} aria-hidden />
        </span>
      ) : null}
      <Heading className={cn("font-semibold text-foreground", Icon && "mt-3", page ? "text-base" : "text-sm")}>
        {title}
      </Heading>
      {description ? (
        <p className={cn("mt-1 max-w-md text-muted-foreground", page ? "text-sm" : "text-[13px]")}>{description}</p>
      ) : null}
      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A grey placeholder block for loading skeletons. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-muted", className)} />;
}
