"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function PublishToggle({
  id,
  active,
}: {
  id: string;
  active: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      size="sm"
      variant={active ? "outline" : "default"}
      disabled={pending}
      onClick={() => {
        start(async () => {
          await fetch(`/api/listings/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              active: !active,
              availability: active ? "unpublished" : "available",
            }),
          });
          router.refresh();
        });
      }}
    >
      {pending ? "…" : active ? "Unpublish" : "Publish"}
    </Button>
  );
}
