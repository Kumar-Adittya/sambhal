"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function VisitActions({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const patch = (payload: Record<string, unknown>) => {
    start(async () => {
      await fetch("/api/visits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => patch({ status: "completed", outcome: "interested" })}>
        Mark completed
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => patch({ status: "no_show", outcome: "no_show" })}>
        No-show
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => patch({ status: "cancelled" })}>
        Cancel
      </Button>
    </div>
  );
}
