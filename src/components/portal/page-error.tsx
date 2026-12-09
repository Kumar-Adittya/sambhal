"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/portal/page-states";

/** Shared body for a module's error.tsx: calm message, nothing-lost reassurance, one retry button. */
export function PageError({ what, hint, reset }: { what: string; hint?: string; reset: () => void }) {
  return (
    <EmptyState
      tone="danger"
      icon={AlertTriangle}
      headingLevel={1}
      title={`Couldn't load ${what}`}
      description={hint ?? "Nothing was lost. Check your connection and try again."}
      actions={<Button onClick={reset}>Try again</Button>}
    />
  );
}
