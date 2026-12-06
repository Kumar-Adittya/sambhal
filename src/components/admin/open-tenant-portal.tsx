"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Super-admin: switch preview cookie to this dealer, then open portal. */
export function OpenTenantPortal({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      className="text-[var(--muted-foreground)] underline disabled:opacity-50"
      onClick={() => {
        start(async () => {
          await fetch("/api/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug }),
          });
          router.push("/portal");
          router.refresh();
        });
      }}
    >
      {pending ? "Opening…" : "Portal"}
    </button>
  );
}
