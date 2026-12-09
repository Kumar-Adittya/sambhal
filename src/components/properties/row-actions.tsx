"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Eye, EyeOff, FileText, Loader2, MoreHorizontal, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

const itemClass =
  "flex h-8 cursor-default select-none items-center gap-2 rounded-sm px-2 text-[13px] outline-none data-[highlighted]:bg-accent data-[disabled]:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted-foreground";

/** Edit button plus a compact menu. Publish/unpublish sends the same request as before. */
export function PropertyRowActions({ id, title, active }: { id: string; title: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function togglePublish() {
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
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button asChild size="sm" variant="outline">
        <Link href={`/portal/properties/${id}/edit`}>Edit</Link>
      </Button>
      <Menu.Root>
        <Menu.Trigger asChild>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`More actions for ${title}`} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={6}
            className="z-50 min-w-[11rem] rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          >
            <Menu.Item asChild className={itemClass}>
              <Link href={`/portal/properties/${id}`}>
                <FileText /> View details
              </Link>
            </Menu.Item>
            <Menu.Item asChild className={itemClass}>
              <Link href={`/portal/properties/${id}/edit`}>
                <Pencil /> Edit details
              </Link>
            </Menu.Item>
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item className={itemClass} onSelect={togglePublish}>
              {active ? <EyeOff /> : <Eye />}
              {active ? "Unpublish" : "Publish"}
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}
