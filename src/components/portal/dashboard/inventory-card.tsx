"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type InventoryItem = {
  bhk: number | null;
  locality: string | null;
  city: string | null;
  price: number;
  property_type: string | null;
  listing_type: string;
  category: string | null;
};

const GROUPS = {
  bhk: "Size (BHK)",
  location: "Location",
  budget: "Budget",
  type: "Property type",
  deal: "Sale or rent",
} as const;
type GroupKey = keyof typeof GROUPS;

const isRent = (i: InventoryItem) => i.listing_type === "rent" || i.listing_type === "lease";
const title = (s: string) => s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Fixed order for groups that have a natural sequence; others sort by count. */
const ORDER: Partial<Record<GroupKey, string[]>> = {
  bhk: ["1 BHK", "2 BHK", "3 BHK", "4 BHK+", "Other"],
  budget: ["Under ₹50L", "₹50L–1Cr", "₹1–2Cr", "₹2Cr+", "For rent"],
  deal: ["For sale", "For rent"],
};

function bucket(group: GroupKey, i: InventoryItem): string {
  switch (group) {
    case "bhk":
      if (i.category === "commercial" || !i.bhk) return "Other";
      return i.bhk >= 4 ? "4 BHK+" : `${i.bhk} BHK`;
    case "location":
      return (i.locality || i.city || "Not set").trim();
    case "budget":
      if (isRent(i)) return "For rent";
      if (i.price < 5e6) return "Under ₹50L";
      if (i.price < 1e7) return "₹50L–1Cr";
      if (i.price < 2e7) return "₹1–2Cr";
      return "₹2Cr+";
    case "type":
      if (i.category === "commercial") return "Commercial";
      return i.property_type ? title(i.property_type) : "Other";
    case "deal":
      return isRent(i) ? "For rent" : "For sale";
  }
}

// Restrained single-hue ramp from the brand blue, with a neutral for the tail.
const SHADES = [
  "var(--primary)",
  "color-mix(in oklab, var(--primary) 68%, var(--card))",
  "color-mix(in oklab, var(--primary) 44%, var(--card))",
  "color-mix(in oklab, var(--primary) 26%, var(--card))",
  "color-mix(in oklab, var(--muted-foreground) 30%, var(--card))",
];

export function InventoryCard({ items }: { items: InventoryItem[] }) {
  const [group, setGroup] = useState<GroupKey>("bhk");
  const total = items.length;
  const forRent = items.filter(isRent).length;

  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of items) {
      const k = bucket(group, i);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    let list = [...counts.entries()].map(([label, count]) => ({ label, count }));
    const order = ORDER[group];
    if (order) {
      list.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    } else {
      list.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      if (list.length > 5) {
        const rest = list.slice(4).reduce((s, r) => s + r.count, 0);
        list = [...list.slice(0, 4), { label: "Others", count: rest }];
      }
    }
    return list;
  }, [items, group]);

  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold leading-6 tracking-[-0.01em]">Available properties</h3>
            <p className="text-[13px] leading-[18px] text-muted-foreground">Ready to show customers</p>
          </div>
        </div>
        {total > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border bg-card px-2 text-xs font-medium text-muted-foreground shadow-xs hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="sr-only">Group by: </span>
              {GROUPS[group]}
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Group by</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={group} onValueChange={(v) => setGroup(v as GroupKey)}>
                {(Object.keys(GROUPS) as GroupKey[]).map((k) => (
                  <DropdownMenuRadioItem key={k} value={k}>
                    {GROUPS[k]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
          <p className="text-sm font-medium">No properties available right now</p>
          <p className="mt-1 text-[13px] text-muted-foreground">Add a property to start sharing it with customers.</p>
          <Link href="/portal/properties" className="mt-3 text-[13px] font-medium text-primary hover:underline">
            Add property
          </Link>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
          <div className="flex items-baseline gap-2">
            <span className="tabular text-[28px] font-semibold leading-[34px] tracking-tight">{total}</span>
            <span className="text-[13px] text-muted-foreground">
              {total - forRent} for sale · {forRent} for rent
            </span>
          </div>
          <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {rows.map((r, i) => (
              <span
                key={r.label}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ flexGrow: r.count, flexBasis: 0, background: SHADES[Math.min(i, SHADES.length - 1)] }}
              />
            ))}
          </div>
          <ul className="mt-3 space-y-0.5 text-[13px]" aria-label={`Available properties by ${GROUPS[group].toLowerCase()}`}>
            {rows.map((r, i) => (
              <li key={r.label} className="flex h-7 items-center gap-2.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-[3px]"
                  style={{ background: SHADES[Math.min(i, SHADES.length - 1)] }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.label}</span>
                <span className="tabular font-medium">{r.count}</span>
                <span className="tabular w-9 text-right text-xs text-muted-foreground">
                  {Math.round((r.count / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/portal/properties"
            className="mt-auto pt-3 text-[13px] font-medium text-primary hover:underline"
          >
            View all properties
          </Link>
        </div>
      )}
    </Card>
  );
}
