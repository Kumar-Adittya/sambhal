"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

const DEALERS = [
  { slug: "aura-estates", label: "Aura Estates (Luxury)" },
  { slug: "nestfind", label: "NestFind Realty (Marketplace)" },
  { slug: "sharma-properties", label: "Sharma Properties (Professional)" },
];

export function AccountSwitcher({ current }: { current: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <select
      className="h-9 rounded-md border border-[var(--line)] bg-white px-2 text-sm"
      value={current}
      disabled={pending}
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
      {DEALERS.map((d) => (
        <option key={d.slug} value={d.slug}>
          {d.label}
        </option>
      ))}
    </select>
  );
}
