"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function LeadChart({ data }: { data: { day: string; count: number }[] }) {
  const chartData =
    data.length > 0
      ? data
      : Array.from({ length: 7 }).map((_, i) => ({
          day: `D-${6 - i}`,
          count: 0,
        }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="leadFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F3D2E" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#0F3D2E" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#d7e0da" />
          <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="#5f6d66" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#5f6d66" />
          <Tooltip />
          <Area
            type="monotone"
            dataKey="count"
            stroke="#0F3D2E"
            fill="url(#leadFill)"
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
