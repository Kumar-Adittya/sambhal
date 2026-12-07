"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Preset = { key: string; label: string };

const segment =
  "inline-flex h-[30px] items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function shortDay(day: string) {
  const d = new Date(`${day}T00:00:00`);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(d);
}

export function RangePicker({
  presets,
  active,
  from,
  to,
  today,
}: {
  presets: Preset[];
  /** Preset key, or "custom". */
  active: string;
  from: string;
  to: string;
  /** Today in dealer time, YYYY-MM-DD. */
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [pending, startTransition] = useTransition();
  const isCustom = active === "custom";
  const invalid = !draftFrom || !draftTo || draftFrom > draftTo;

  function onOpenChange(next: boolean) {
    if (next) {
      setDraftFrom(from);
      setDraftTo(to);
    }
    setOpen(next);
  }

  function apply() {
    if (invalid) return;
    setOpen(false);
    startTransition(() => router.push(`/portal?range=custom&from=${draftFrom}&to=${draftTo}`));
  }

  return (
    <div
      className={cn("inline-flex gap-0.5 rounded-md bg-muted p-[3px]", pending && "opacity-70")}
      role="tablist"
      aria-label="Date range"
    >
      {presets.map((r) => (
        <Link
          key={r.key}
          href={`/portal?range=${r.key}`}
          role="tab"
          aria-selected={active === r.key}
          className={cn(
            segment,
            active === r.key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {r.label}
        </Link>
      ))}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="tab"
            aria-selected={isCustom}
            className={cn(
              segment,
              isCustom || open ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            {isCustom ? (from === to ? shortDay(from) : `${shortDay(from)} – ${shortDay(to)}`) : "Custom"}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[296px]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <p className="text-sm font-semibold">Choose dates</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Every number on the dashboard will use these dates.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="range-from" className="text-xs">From</Label>
                <Input
                  id="range-from"
                  type="date"
                  value={draftFrom}
                  max={draftTo || today}
                  onChange={(e) => setDraftFrom(e.target.value)}
                  className="h-8 px-2 text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="range-to" className="text-xs">To</Label>
                <Input
                  id="range-to"
                  type="date"
                  value={draftTo}
                  min={draftFrom || undefined}
                  max={today}
                  onChange={(e) => setDraftTo(e.target.value)}
                  className="h-8 px-2 text-[13px]"
                />
              </div>
            </div>
            {draftFrom && draftTo && draftFrom > draftTo ? (
              <p className="mt-2 text-xs text-destructive">The start date must be before the end date.</p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={invalid}>
                Apply
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
