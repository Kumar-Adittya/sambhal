"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { day: string; count: number; previous?: number };

function shortDay(day: string) {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return day;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(d);
}

export function LeadChart({ data }: { data: Point[] }) {
  const chartData =
    data.length > 0
      ? data
      : Array.from({ length: 7 }).map((_, i) => ({ day: `D-${6 - i}`, count: 0, previous: 0 }));
  const hasPrevious = chartData.some((d) => typeof d.previous === "number");

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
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
          />
          <Tooltip
            labelFormatter={(v) => shortDay(String(v))}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              boxShadow: "var(--shadow-lg)",
              fontSize: 12,
              color: "var(--popover-foreground)",
            }}
            cursor={{ stroke: "var(--border)" }}
          />
          {hasPrevious ? (
            <Line
              type="monotone"
              dataKey="previous"
              name="Previous period"
              stroke="var(--chart-2)"
              strokeWidth={1.5}
              dot={false}
              activeDot={false}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="count"
            name="Leads"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.08}
            activeDot={{ r: 4, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 2 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
