"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { buildQuery, type SearchParamsRecord } from "@/lib/list-query";

export type CalendarVisit = {
  id: string;
  customer_name: string;
  customer_phone: string;
  scheduled_at: string | Date;
  status: string;
  outcome: string | null;
  notes: string | null;
  listing_title: string | null;
};

function toDate(value: string | Date) {
  if (value instanceof Date) return value;
  const raw = String(value);
  // PGlite/pg may return timestamps without timezone suffix
  return parseISO(raw.includes("T") ? raw : raw.replace(" ", "T"));
}

export function VisitsCalendar({
  visits,
  selectedDate,
  pathname = "/portal/visits",
  searchParams,
}: {
  visits: CalendarVisit[];
  selectedDate?: string;
  pathname?: string;
  searchParams: SearchParamsRecord;
}) {
  const today = startOfDay(new Date());
  const initialMonth = selectedDate ? parseISO(selectedDate) : today;
  const [month, setMonth] = useState(startOfMonth(initialMonth));
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const visitsByDay = useMemo(() => {
    const map = new Map<string, CalendarVisit[]>();
    for (const visit of visits) {
      const key = format(toDate(visit.scheduled_at), "yyyy-MM-dd");
      const list = map.get(key) || [];
      list.push(visit);
      map.set(key, list);
    }
    return map;
  }, [visits]);

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });

  const hoveredVisits = hoveredDay ? visitsByDay.get(hoveredDay) || [] : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{format(month, "MMMM yyyy")}</p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Previous month"
            onClick={() => setMonth((m) => addMonths(m, -1))}
          >
            <ChevronLeft strokeWidth={1.75} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setMonth(startOfMonth(today))}
          >
            Today
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Next month"
            onClick={() => setMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayVisits = visitsByDay.get(key) || [];
          const inMonth = isSameMonth(day, month);
          const selected = selectedDate === key;
          const isToday = isSameDay(day, today);
          const past = day < today;

          return (
            <div
              key={key}
              className="relative flex justify-center"
              onMouseEnter={() => dayVisits.length && setHoveredDay(key)}
              onMouseLeave={() => setHoveredDay((prev) => (prev === key ? null : prev))}
            >
              <Link
                href={`${pathname}${buildQuery(searchParams, {
                  date: selected ? null : key,
                  page: 1,
                })}`}
                aria-label={`${format(day, "d MMMM")}${dayVisits.length ? `, ${dayVisits.length} visit${dayVisits.length > 1 ? "s" : ""}` : ""}`}
                aria-pressed={selected}
                className={cn(
                  "flex h-11 w-11 flex-col items-center justify-center gap-1 rounded-md text-sm tabular transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-primary font-semibold text-primary-foreground"
                    : isToday
                      ? "bg-brand-soft font-semibold text-brand-soft-foreground"
                      : "hover:bg-accent",
                  !inMonth && !selected && "text-muted-foreground opacity-50",
                )}
              >
                <span className="leading-none">{format(day, "d")}</span>
                <span className="flex h-1 gap-0.5">
                  {dayVisits.slice(0, 3).map((v) => (
                    <span
                      key={v.id}
                      className={cn(
                        "h-1 w-1 rounded-full",
                        selected ? "bg-primary-foreground" : past ? "bg-muted-foreground" : "bg-primary",
                      )}
                    />
                  ))}
                </span>
              </Link>

              {hoveredDay === key && hoveredVisits.length > 0 && (
                <div className="absolute left-1/2 top-full z-30 mt-1 w-64 -translate-x-1/2 rounded-lg border border-border bg-popover p-3 text-left text-popover-foreground shadow-overlay">
                  <p className="text-xs font-medium text-muted-foreground">
                    {format(day, "EEE, d MMM")} · {hoveredVisits.length} visit{hoveredVisits.length > 1 ? "s" : ""}
                  </p>
                  <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto">
                    {hoveredVisits.map((v) => (
                      <li key={v.id} className="py-2 text-xs first:pt-0 last:pb-0">
                        <p className="font-medium text-foreground">
                          {format(toDate(v.scheduled_at), "h:mm a")} · {v.customer_name}
                        </p>
                        <p className="truncate text-muted-foreground">{v.listing_title || "General visit"}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {selectedDate ? (
        <Link
          href={`${pathname}${buildQuery(searchParams, { date: null, page: 1 })}`}
          className="block text-center text-[13px] font-medium text-primary hover:underline"
        >
          Show all dates
        </Link>
      ) : (
        <p className="text-center text-xs text-muted-foreground">Pick a day to filter the agenda.</p>
      )}
    </div>
  );
}
