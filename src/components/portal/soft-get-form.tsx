"use client";

import { useRouter } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { signalNavStart } from "@/components/portal/nav-progress";

/**
 * A GET form that navigates client-side instead of reloading the whole page.
 * Same action, same field names, same resulting URL as a native GET form, so it
 * still works without JavaScript. Soft navigation keeps the shell on screen and
 * lets the top progress bar and the Sambhaal loader show while the page loads.
 */
export function SoftGetForm({
  action,
  className,
  role,
  children,
}: {
  action: string;
  className?: string;
  role?: string;
  children: ReactNode;
}) {
  const router = useRouter();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    new FormData(e.currentTarget).forEach((value, key) => {
      if (typeof value === "string") params.append(key, value);
    });
    const qs = params.toString();
    const href = qs ? `${action}?${qs}` : action;
    if (href === `${window.location.pathname}${window.location.search}`) {
      router.refresh();
      return;
    }
    signalNavStart();
    router.push(href);
  }

  return (
    <form
      action={action}
      method="get"
      role={role}
      className={className}
      onSubmit={onSubmit}
      onFocus={() => router.prefetch(action)}
    >
      {children}
    </form>
  );
}
