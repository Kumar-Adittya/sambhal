import { cn } from "@/lib/utils";
import type { ThemeId } from "@/components/microsite/site-model";

/**
 * Structural thumbnails: show how each theme composes a page (not just its colours), so agents can
 * compare layouts at a glance. Uses neutral tokens plus the agent's own primary colour.
 */
export function ThemeWireframe({ id, primary }: { id: ThemeId; primary: string }) {
  const line = "rounded-full bg-muted-foreground opacity-25";
  const block = "rounded-[3px] bg-muted-foreground opacity-15";
  const accent = { background: primary };

  if (id === "luxury") {
    return (
      <div className="flex h-36 flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-card p-1.5" aria-hidden>
        <div className="relative flex h-16 shrink-0 flex-col justify-end gap-1 rounded-[3px] bg-foreground p-2 opacity-80">
          <span className="h-1 w-10 rounded-full bg-card opacity-60" />
          <span className="h-2 w-20 rounded-full bg-card" />
          <span className="h-2 w-14 rounded-full bg-card" />
        </div>
        <div className="grid flex-1 grid-cols-[1.4fr_1fr] gap-1.5">
          <div className={block} />
          <div className="grid gap-1.5">
            <div className={block} />
            <div className={block} />
          </div>
        </div>
        <div className="flex gap-1.5">
          <span className={cn(line, "h-1 w-1/3")} />
          <span className={cn(line, "h-1 w-1/4")} />
        </div>
      </div>
    );
  }
  if (id === "marketplace") {
    return (
      <div className="flex h-36 flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-card p-1.5" aria-hidden>
        <div className="flex items-center justify-between">
          <span className={cn(line, "h-1.5 w-10")} />
          <span className="h-2 w-6 rounded-sm" style={accent} />
        </div>
        <div className="grid grid-cols-[1fr_0.45fr] gap-1.5">
          <div className="space-y-1">
            <span className={cn(line, "block h-2 w-3/4")} />
            <div className="flex gap-1 rounded-[3px] border border-border p-1">
              <span className={cn(block, "h-3 flex-1")} />
              <span className={cn(block, "h-3 flex-1")} />
              <span className={cn(block, "h-3 flex-1")} />
              <span className="h-3 w-5 rounded-[2px]" style={accent} />
            </div>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2.5 flex-1 rounded-[2px] border border-border" />
              ))}
            </div>
          </div>
          <div className={block} />
        </div>
        <div className="grid flex-1 grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-0.5 rounded-[3px] border border-border p-0.5">
              <div className={cn(block, "flex-1")} />
              <span className={cn(line, "h-1 w-3/4")} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-36 flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-card p-1.5" aria-hidden>
      <div className="flex items-center justify-between">
        <span className={cn(line, "h-1.5 w-10")} />
        <span className="h-2 w-8 rounded-full" style={accent} />
      </div>
      <div className="grid grid-cols-[1fr_0.8fr] items-center gap-2">
        <div className="space-y-1">
          <span className="block h-1.5 w-12 rounded-full bg-muted" />
          <span className={cn(line, "block h-2 w-full")} />
          <span className={cn(line, "block h-2 w-2/3")} />
          <div className="flex gap-1 pt-0.5">
            <span className="h-2.5 w-8 rounded-full" style={accent} />
            <span className="h-2.5 w-6 rounded-full border border-border" />
          </div>
        </div>
        <div className="relative h-14 rounded-lg bg-muted-foreground opacity-20" />
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-1 rounded-md bg-muted p-1">
            <span className="h-3 w-3 shrink-0 rounded-full bg-muted-foreground opacity-25" />
            <span className={cn(line, "h-1 flex-1")} />
          </div>
        ))}
      </div>
      <div className="grid h-7 grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-md bg-muted-foreground opacity-15" />
        ))}
      </div>
    </div>
  );
}
