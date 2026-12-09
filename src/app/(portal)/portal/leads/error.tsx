"use client";

import { PageError } from "@/components/portal/page-error";

/** Shown if the lead list can't be loaded (e.g. the database is briefly unreachable). */
export default function LeadsError({ reset }: { error: Error; reset: () => void }) {
  return <PageError what="your leads" reset={reset} />;
}
