"use client";

import { PageError } from "@/components/portal/page-error";

/** Shown if the queue can't be loaded (e.g. the database is briefly unreachable). */
export default function FollowUpsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <PageError
      what="your follow-ups"
      hint="Nothing was lost. Check your connection and try again. Your leads are still on the Leads page."
      reset={reset}
    />
  );
}
