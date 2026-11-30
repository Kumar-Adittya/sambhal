"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function BrochureGenerate({
  listings,
}: {
  listings: { id: string; title: string; property_code: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const listing_id = String(fd.get("listing_id") || "");
        if (!listing_id) return;
        start(async () => {
          await fetch("/api/brochures", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ listing_id }),
          });
          router.refresh();
        });
      }}
    >
      <select
        name="listing_id"
        className="h-10 min-w-[240px] rounded-md border border-[var(--border)] px-3 text-sm"
        defaultValue=""
        required
      >
        <option value="" disabled>
          Select listing
        </option>
        {listings.map((l) => (
          <option key={l.id} value={l.id}>
            {l.property_code} · {l.title}
          </option>
        ))}
      </select>
      <Button type="submit" disabled={pending}>
        {pending ? "Generating…" : "Generate brochure"}
      </Button>
    </form>
  );
}
