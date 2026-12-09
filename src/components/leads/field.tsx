import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Label + control + help / error line, used by the lead forms. */
export function Field({
  id,
  label,
  required,
  error,
  help,
  className,
  children,
  hideOptional,
}: {
  id: string;
  label: string;
  required?: boolean;
  /** For fields that always have a value (selects with a default). */
  hideOptional?: boolean;
  error?: string;
  help?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {required ? (
          <span className="ml-0.5 text-destructive" aria-hidden>
            *
          </span>
        ) : hideOptional ? null : (
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">optional</span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="text-xs text-muted-foreground">{help}</p>
      ) : null}
    </div>
  );
}
