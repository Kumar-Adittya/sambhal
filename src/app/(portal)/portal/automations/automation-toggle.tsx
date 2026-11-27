"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function AutomationToggle({ id, enabled }: { id: string; enabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={enabled ? "outline" : "default"}
      disabled={pending}
      onClick={() => {
        start(async () => {
          await fetch("/api/automations", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, enabled: !enabled }),
          });
          router.refresh();
        });
      }}
    >
      {pending ? "…" : enabled ? "Disable" : "Enable"}
    </Button>
  );
}
