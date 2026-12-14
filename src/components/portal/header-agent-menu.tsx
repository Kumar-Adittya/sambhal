"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ChevronDown, Coffee, LogIn, LogOut, PauseCircle } from "lucide-react";
import { broadcastLogout } from "@/components/auth/session-sync";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { AgentAvailability } from "@/lib/whatsapp/agent-routing";

const STATUS_LABEL: Record<AgentAvailability, string> = {
  available: "Checked in",
  busy: "Busy",
  lunch_break: "On break",
  on_leave: "On leave",
  checked_out: "Checked out",
};

const STATUS_DOT: Record<AgentAvailability, string> = {
  available: "bg-emerald-500",
  busy: "bg-amber-500",
  lunch_break: "bg-orange-500",
  on_leave: "bg-slate-400",
  checked_out: "bg-muted-foreground/50",
};

export function HeaderAgentMenu({
  userName,
  initialAvailability = "available",
}: {
  userName: string;
  initialAvailability?: AgentAvailability;
}) {
  const router = useRouter();
  const [availability, setAvailability] = useState<AgentAvailability>(initialAvailability);
  const [pending, start] = useTransition();

  useEffect(() => {
    start(async () => {
      const res = await fetch("/api/agent/presence");
      if (!res.ok) return;
      const data = (await res.json()) as { availability?: AgentAvailability };
      if (data.availability) setAvailability(data.availability);
    });
  }, []);

  function setStatus(next: AgentAvailability) {
    start(async () => {
      const res = await fetch("/api/agent/presence", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: next }),
      });
      if (!res.ok) return;
      setAvailability(next);
      router.refresh();
    });
  }

  function logout() {
    start(async () => {
      // Check out on logout so chats stop auto-assigning to a closed session.
      await fetch("/api/agent/presence", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: "checked_out" }),
      }).catch(() => undefined);
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) return;
      broadcastLogout();
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending}
          className="inline-flex h-8 max-w-[11rem] items-center gap-2 rounded-md border border-border bg-card px-2.5 text-[13px] font-medium shadow-xs hover:bg-accent disabled:opacity-60"
          aria-label="Account and availability"
        >
          <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[availability])} aria-hidden />
          <span className="truncate">{userName}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          Status · {STATUS_LABEL[availability]}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending || availability === "available"}
          onSelect={() => setStatus("available")}
        >
          <LogIn className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
          Check in
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending || availability === "lunch_break"}
          onSelect={() => setStatus("lunch_break")}
        >
          <Coffee className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
          Take break
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending || availability === "checked_out"}
          onSelect={() => setStatus("checked_out")}
        >
          <PauseCircle className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
          Check out
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={pending} onSelect={() => logout()}>
          <LogOut className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
