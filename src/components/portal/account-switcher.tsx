"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export type SwitcherDealer = {
  slug: string;
  label: string;
};

export function AccountSwitcher({
  current,
  dealers,
}: {
  current: string;
  dealers: SwitcherDealer[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const options =
    dealers.length > 0
      ? dealers
      : [{ slug: current, label: current }];

  return (
    <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
      <span className="hidden sm:inline">Preview tenant</span>
      <select
        className="h-9 max-w-[14rem] rounded-md border border-[var(--border)] bg-card px-2 text-sm text-foreground shadow-xs"
        value={options.some((d) => d.slug === current) ? current : options[0]?.slug}
        disabled={pending}
        aria-label="Preview dealer tenant"
        onChange={(e) => {
          const slug = e.target.value;
          start(async () => {
            await fetch("/api/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug }),
            });
            router.refresh();
          });
        }}
      >
        {options.map((d) => (
          <option key={d.slug} value={d.slug}>
            {d.label}
          </option>
        ))}
      </select>
    </label>
  );
}
