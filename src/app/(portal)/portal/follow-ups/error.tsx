"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown if the queue can't be loaded (e.g. the database is briefly unreachable). */
export default function FollowUpsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-border bg-card px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-destructive-soft text-destructive" aria-hidden>
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-foreground">Couldn&apos;t load your follow-ups</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        Nothing was lost. Check your connection and try again. Your leads are still on the Leads page.
      </p>
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
