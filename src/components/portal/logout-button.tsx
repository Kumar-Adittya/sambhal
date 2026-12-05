"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { broadcastLogout } from "@/components/auth/session-sync";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => {
        start(async () => {
          const res = await fetch("/api/auth/logout", { method: "POST" });
          if (!res.ok) return;
          broadcastLogout();
          router.replace("/login");
          router.refresh();
        });
      }}
    >
      {pending ? "…" : "Log out"}
    </Button>
  );
}
