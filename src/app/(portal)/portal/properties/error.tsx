"use client";

import { PageError } from "@/components/portal/page-error";

/** Shown if the property list can't be loaded (e.g. the database is briefly unreachable). */
export default function PropertiesError({ reset }: { error: Error; reset: () => void }) {
  return <PageError what="your properties" reset={reset} />;
}
