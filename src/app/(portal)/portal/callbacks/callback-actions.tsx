"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function CallbackComplete({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      disabled={pending}
      onClick={() => {
        start(async () => {
          await fetch("/api/callbacks", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, status: "completed" }),
          });
          router.refresh();
        });
      }}
    >
      {pending ? "…" : "Mark complete"}
    </Button>
  );
}
