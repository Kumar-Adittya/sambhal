"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { sourceLabel } from "@/lib/ui-format";

const tipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  boxShadow: "var(--shadow-lg)",
  fontSize: 12,
  color: "var(--popover-foreground)",
} as const;

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="grid h-56 place-items-center text-sm text-muted-foreground">{label}</div>
  );
}

export function LeadsByPortalChart({
  data,
}: {
  data: { portal: string; count: number }[];
}) {
  if (!data.length) return <EmptyChart label="No portal enquiries in this range" />;
  const chartData = data.map((d) => ({
    ...d,
    label: sourceLabel(d.portal),
  }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Bar dataKey="count" name="Enquiries" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyEnquiryChart({
  data,
}: {
  data: { month: string; count: number }[];
}) {
  if (!data.length) return <EmptyChart label="No monthly enquiry trend yet" />;
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Area
            type="monotone"
            dataKey="count"
            name="Enquiries"
            stroke="var(--chart-1)"
            fill="var(--chart-1)"
            fillOpacity={0.08}
            strokeWidth={2}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PublicationTrendChart({
  data,
}: {
  data: { day: string; success: number; failed: number; demo: number }[];
}) {
  if (!data.length) return <EmptyChart label="No sync activity in this range" />;
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Legend />
          <Line
            type="monotone"
            dataKey="success"
            name="Success"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="failed"
            name="Failed"
            stroke="var(--destructive)"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="demo"
            name="Demo"
            stroke="var(--chart-2)"
            strokeWidth={1.5}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ConversionFunnelChart({
  data,
}: {
  data: { stage: string; count: number }[];
}) {
  if (!data.length || data.every((d) => d.count === 0)) {
    return <EmptyChart label="No funnel data in this range" />;
  }
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="space-y-3 py-2">
      {data.map((d) => (
        <div key={d.stage}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{d.stage}</span>
            <span className="tabular text-muted-foreground">{d.count}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-[var(--chart-1)]"
              style={{ width: `${Math.max(4, (d.count / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PropertyEnquiryChart({
  data,
}: {
  data: {
    property_code: string | null;
    title: string | null;
    enquiries: number;
    converted: number;
  }[];
}) {
  if (!data.length) return <EmptyChart label="No property-linked portal enquiries" />;
  const chartData = data.map((d) => ({
    label: d.property_code || "Unlinked",
    enquiries: d.enquiries,
    converted: d.converted,
  }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Legend />
          <Bar dataKey="enquiries" name="Enquiries" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="converted" name="Converted" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AgentConversionChart({
  data,
}: {
  data: {
    name: string | null;
    enquiries: number;
    converted: number;
    conversion_rate: number;
  }[];
}) {
  if (!data.length) return <EmptyChart label="No agent assignments for portal leads" />;
  const chartData = data.map((d) => ({
    label: d.name || "Unassigned",
    enquiries: d.enquiries,
    converted: d.converted,
  }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Legend />
          <Bar dataKey="enquiries" name="Enquiries" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="converted" name="Converted" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VisitsByPortalChart({
  data,
}: {
  data: { portal: string; count: number }[];
}) {
  if (!data.length) return <EmptyChart label="No portal-sourced site visits yet" />;
  const chartData = data.map((d) => ({ ...d, label: sourceLabel(d.portal) }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tipStyle} />
          <Bar dataKey="count" name="Visits" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
