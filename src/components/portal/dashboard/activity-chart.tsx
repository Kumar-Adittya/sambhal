"use client";

import { useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";

export type ActivityPoint = {
  day: string;
  enquiries: number;
  followups: number;
  visits: number;
  deals: number;
};

type SeriesKey = Exclude<keyof ActivityPoint, "day">;

export const ACTIVITY_SERIES: { key: SeriesKey; label: string; color: string }[] = [
  { key: "enquiries", label: "New enquiries", color: "var(--chart-1)" },
  { key: "followups", label: "Follow-ups done", color: "var(--chart-4)" },
  { key: "visits", label: "Property visits booked", color: "var(--chart-3)" },
  { key: "deals", label: "Deals closed", color: "var(--success)" },
];

function shortDay(day: string) {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return day;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(d);
}

function longDay(day: string) {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return day;
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(d);
}

function ActivityTooltip({
  active,
  payload,
  label,
  available,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
  label?: string | number;
  available: SeriesKey[];
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as ActivityPoint | undefined;
  if (!point) return null;
  return (
    <div className="min-w-[184px] rounded-md border border-border bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-lg">
      <p className="mb-1.5 font-medium">{longDay(String(label))}</p>
      <ul className="space-y-1">
        {ACTIVITY_SERIES.filter((s) => available.includes(s.key)).map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-[3px]" style={{ background: s.color }} aria-hidden />
            <span className="flex-1 text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">{point[s.key]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActivityChart({
  data,
  available = ["enquiries", "followups", "visits", "deals"],
}: {
  data: ActivityPoint[];
  /** Series that have real data behind them. */
  available?: SeriesKey[];
}) {
  const [hidden, setHidden] = useState<SeriesKey[]>([]);
  const series = ACTIVITY_SERIES.filter((s) => available.includes(s.key));
  const totals = Object.fromEntries(
    series.map((s) => [s.key, data.reduce((sum, d) => sum + d[s.key], 0)]),
  ) as Record<SeriesKey, number>;
  const empty = series.every((s) => totals[s.key] === 0);

  function toggle(key: SeriesKey) {
    setHidden((h) => {
      if (h.includes(key)) return h.filter((k) => k !== key);
      // Keep at least one line on the chart.
      if (series.length - h.length <= 1) return h;
      return [...h, key];
    });
  }

  return (
    <div>
      <div className={cn("grid gap-2", series.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
        {series.map((s) => {
          const off = hidden.includes(s.key);
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={!off}
              onClick={() => toggle(s.key)}
              title={off ? `Show ${s.label.toLowerCase()}` : `Hide ${s.label.toLowerCase()}`}
              className={cn(
                "rounded-md border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                off ? "border-dashed border-border bg-card" : "border-border bg-card hover:bg-accent",
              )}
            >
              <span className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", off && "opacity-60")}>
                <span
                  className="h-2 w-2 shrink-0 rounded-[3px]"
                  style={{ background: off ? "transparent" : s.color, boxShadow: `inset 0 0 0 1.5px ${s.color}` }}
                  aria-hidden
                />
                <span className="truncate">{s.label}</span>
              </span>
              <span
                className={cn(
                  "tabular mt-1 block text-xl font-semibold leading-7 tracking-tight",
                  off && "text-muted-foreground",
                )}
              >
                {totals[s.key].toLocaleString("en-IN")}
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative mt-5 h-56 w-full">
        {empty ? (
          <p className="absolute inset-0 z-10 grid place-items-center text-[13px] text-muted-foreground">
            No activity in these dates yet.
          </p>
        ) : null}
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="day"
              tickFormatter={shortDay}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip
              content={<ActivityTooltip available={series.map((s) => s.key)} />}
              cursor={{ stroke: "var(--border)" }}
            />
            {series.map((s) =>
              s.key === "enquiries" ? (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  hide={hidden.includes(s.key)}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={s.color}
                  fillOpacity={0.07}
                  activeDot={{ r: 4, fill: "var(--card)", stroke: s.color, strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ) : (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  hide={hidden.includes(s.key)}
                  stroke={s.color}
                  strokeWidth={1.75}
                  dot={false}
                  activeDot={{ r: 3.5, fill: "var(--card)", stroke: s.color, strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
