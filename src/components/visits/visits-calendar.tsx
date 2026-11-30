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
  differenceInCalendarDays,
} from "date-fns";
import { Button } from "@/components/ui/button";
import { buildQuery, type SearchParamsRecord } from "@/lib/list-query";
import { formatDateTime } from "@/lib/utils";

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

function visitTone(visitDate: Date, today: Date): "today" | "tomorrow" | "past" | "future" {
  const day = startOfDay(visitDate);
  const now = startOfDay(today);
  const diff = differenceInCalendarDays(day, now);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff < 0) return "past";
  return "future";
}

const TONE_STYLES = {
  today: {
    cell: "bg-red-50 border-red-300",
    dot: "bg-red-500",
    label: "Today",
    text: "text-red-700",
  },
  tomorrow: {
    cell: "bg-amber-50 border-amber-300",
    dot: "bg-amber-400",
    label: "Tomorrow",
    text: "text-amber-700",
  },
  past: {
    cell: "bg-emerald-50 border-emerald-300",
    dot: "bg-emerald-500",
    label: "Earlier",
    text: "text-emerald-700",
  },
  future: {
    cell: "bg-slate-100 border-slate-300",
    dot: "bg-slate-400",
    label: "Future",
    text: "text-slate-600",
  },
} as const;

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
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setMonth((m) => addMonths(m, -1))}
        >
          Prev
        </Button>
        <p className="text-base font-semibold tracking-tight text-foreground">
          {format(month, "MMMM yyyy")}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setMonth((m) => addMonths(m, 1))}
        >
          Next
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayVisits = visitsByDay.get(key) || [];
          const inMonth = isSameMonth(day, month);
          const selected = selectedDate === key;
          const tone =
            dayVisits.length > 0 ? visitTone(day, today) : null;
          const styles = tone ? TONE_STYLES[tone] : null;

          return (
            <div
              key={key}
              className="relative"
              onMouseEnter={() => dayVisits.length && setHoveredDay(key)}
              onMouseLeave={() => setHoveredDay((prev) => (prev === key ? null : prev))}
            >
              <Link
                href={`${pathname}${buildQuery(searchParams, {
                  date: selected ? null : key,
                  page: 1,
                })}`}
                className={[
                  "flex min-h-[64px] flex-col rounded-md border p-1 text-left transition",
                  inMonth ? "bg-white" : "bg-[var(--muted)] opacity-50",
                  styles?.cell || "border-[var(--border)]",
                  selected ? "ring-2 ring-[var(--primary)]" : "",
                  isSameDay(day, today) && !dayVisits.length ? "border-red-200" : "",
                ].join(" ")}
              >
                <span
                  className={[
                    "text-xs font-semibold",
                    styles?.text || "text-[var(--foreground)]",
                    isSameDay(day, today) ? "underline decoration-red-400" : "",
                  ].join(" ")}
                >
                  {format(day, "d")}
                </span>
                {dayVisits.length > 0 && (
                  <div className="mt-auto space-y-0.5">
                    <div className="flex flex-wrap gap-0.5">
                      {dayVisits.slice(0, 3).map((v) => (
                        <span
                          key={v.id}
                          className={`h-1.5 w-1.5 rounded-full ${TONE_STYLES[visitTone(toDate(v.scheduled_at), today)].dot}`}
                          title={v.customer_name}
                        />
                      ))}
                    </div>
                    <p className={`truncate text-[10px] ${styles?.text || ""}`}>
                      {dayVisits.length} visit{dayVisits.length > 1 ? "s" : ""}
                    </p>
                  </div>
                )}
              </Link>

              {hoveredDay === key && hoveredVisits.length > 0 && (
                <div className="absolute left-1/2 top-full z-30 mt-1 w-64 -translate-x-1/2 rounded-lg border border-[var(--border)] bg-white p-3 text-left shadow-xl">
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">
                    {format(day, "EEE, d MMM")} · {styles?.label}
                  </p>
                  <div className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                    {hoveredVisits.map((v) => (
                      <div key={v.id} className="rounded-md bg-[var(--muted)] p-2 text-xs">
                        <p className="font-medium text-[var(--foreground)]">{v.customer_name}</p>
                        <p className="text-[var(--muted-foreground)]">{v.customer_phone}</p>
                        <p className="text-[var(--muted-foreground)]">
                          {formatDateTime(v.scheduled_at)}
                        </p>
                        <p className="text-[var(--muted-foreground)]">
                          {v.listing_title || "General visit"} · {v.status}
                        </p>
                        {v.notes && <p className="mt-1 italic">{v.notes}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] text-[var(--muted-foreground)]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-500" /> Today
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> 1 day before (tomorrow)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Earlier
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-400" /> Future
        </span>
      </div>
    </div>
  );
}
