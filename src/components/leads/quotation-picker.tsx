"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn, formatInr } from "@/lib/utils";

export type PickedQuotation = {
  id: string;
  quotation_number: string;
  status: string;
  total: number | null;
  recipient_name: string | null;
  listing_title: string | null;
};

/** Search quotations by number or recipient and pick one to link to the lead. */
export function QuotationPicker({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: PickedQuotation | null;
  onChange: (q: PickedQuotation | null) => void;
  invalid?: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState<PickedQuotation[]>([]);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      try {
        const res = await fetch(`/api/quotations?limit=8&q=${encodeURIComponent(q.trim())}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error("failed");
        const data = (await res.json()) as { quotations: PickedQuotation[] };
        setResults(data.quotations || []);
        setActive(0);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFailed(true);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm">
        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">{value.quotation_number}</span>
          {value.recipient_name ? (
            <span className="text-muted-foreground"> · {value.recipient_name}</span>
          ) : null}
          {value.total != null ? (
            <span className="text-muted-foreground"> · {formatInr(Number(value.total))}</span>
          ) : null}
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Remove quotation"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const listId = `${id}-list`;
  return (
    <div ref={boxRef} className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid || undefined}
        value={q}
        placeholder="Search by quotation number or recipient"
        className={cn("pl-9", invalid && "border-destructive")}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && results[active]) {
            e.preventDefault();
            onChange(results[active]!);
            setOpen(false);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-popover p-1 text-sm shadow-lg"
        >
          {loading ? (
            <li className="flex items-center gap-2 px-2 py-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </li>
          ) : failed ? (
            <li className="px-2 py-2 text-destructive">Couldn&apos;t load quotations. Try again.</li>
          ) : results.length === 0 ? (
            <li className="px-2 py-2 text-muted-foreground">
              {q ? "No quotation matches. You can save without one." : "No quotations yet."}
            </li>
          ) : (
            results.map((r, i) => (
              <li
                key={r.id}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(r);
                  setOpen(false);
                }}
                className={cn("cursor-pointer rounded px-2 py-1.5", i === active && "bg-accent")}
              >
                <span className="block truncate">
                  <span className="font-medium">{r.quotation_number}</span>
                  <span className="text-muted-foreground"> · {r.status}</span>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {[r.recipient_name, r.listing_title, r.total != null ? formatInr(Number(r.total)) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
