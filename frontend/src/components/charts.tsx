"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type {
  DashboardCategoryCount,
  DashboardResponseBucket,
  DashboardTimeBucket,
} from "@/types";

const COLORS = {
  critical: "#EF4444",
  high: "#F97316",
  medium: "#FACC15",
  low: "#3B82F6",
  violet: "#8B5CF6",
  cyan: "#06B6D4",
  green: "#10B981",
  red: "#EF4444",
  amber: "#F59E0B",
  gray: "#64748B",
};

const tooltipStyle = {
  backgroundColor: "#151F35",
  border: "1px solid #263354",
  borderRadius: "10px",
  color: "#E8EEF9",
  fontSize: "11px",
} as const;

function formatBucket(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const sameDay = date.getUTCHours() === 0 && date.getUTCMinutes() === 0;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    ...(sameDay ? {} : { hour: "2-digit" }),
    timeZone: "UTC",
  }).format(date);
}

export function AlertsTrendChart({ data }: { data: DashboardTimeBucket[] }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Alerts over time by severity">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#263354" strokeOpacity={0.5} vertical={false} />
          <XAxis
            dataKey="bucket"
            tickFormatter={formatBucket}
            tick={{ fill: "#9AA8C7", fontSize: 10 }}
            axisLine={{ stroke: "#263354" }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis tick={{ fill: "#9AA8C7", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatBucket(String(value))} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9AA8C7" }} />
          <Area type="monotone" dataKey="critical" stackId="1" stroke={COLORS.critical} fill={COLORS.critical} fillOpacity={0.55} name="Critical" />
          <Area type="monotone" dataKey="high" stackId="1" stroke={COLORS.high} fill={COLORS.high} fillOpacity={0.55} name="High" />
          <Area type="monotone" dataKey="medium" stackId="1" stroke={COLORS.medium} fill={COLORS.medium} fillOpacity={0.45} name="Medium" />
          <Area type="monotone" dataKey="low" stackId="1" stroke={COLORS.low} fill={COLORS.low} fillOpacity={0.45} name="Low" />
          <Line type="monotone" dataKey="total" stroke="#E8EEF9" strokeWidth={1.5} dot={false} name="Total" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SeverityDonut({
  counts,
}: {
  counts: { critical: number; high: number; medium: number; low: number; informational?: number };
}) {
  const data = [
    { name: "Critical", value: counts.critical, fill: COLORS.critical },
    { name: "High", value: counts.high, fill: COLORS.high },
    { name: "Medium", value: counts.medium, fill: COLORS.medium },
    { name: "Low", value: counts.low, fill: COLORS.low },
    { name: "Informational", value: counts.informational ?? 0, fill: "#94A3B8" },
  ].filter((entry) => entry.value > 0);
  const total = data.reduce((sum, entry) => sum + entry.value, 0);

  if (total === 0) {
    return <p className="py-10 text-center text-xs text-soc-faint">No alerts in the selected range.</p>;
  }

  return (
    <div className="h-64 w-full" role="img" aria-label="Alert severity distribution">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="#0B1020"
            strokeWidth={2}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.fill} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`${value}`, String(name)]} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9AA8C7" }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBarChart({ data }: { data: DashboardCategoryCount[] }) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-soc-faint">No categorized alerts in the selected range.</p>;
  }
  return (
    <div className="h-64 w-full" role="img" aria-label="Attack categories">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#263354" strokeOpacity={0.5} horizontal={false} />
          <XAxis type="number" tick={{ fill: "#9AA8C7", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="category"
            tick={{ fill: "#C7D2E4", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={150}
          />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(59,130,246,0.08)" }} />
          <Bar dataKey="count" name="Alerts" radius={[0, 8, 8, 0]} fill={COLORS.violet} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const INCIDENT_COLORS: Record<string, string> = {
  new: COLORS.amber,
  open: COLORS.low,
  investigating: COLORS.high,
  resolved: COLORS.green,
  closed: COLORS.gray,
};

export function IncidentStatusDonut({ counts }: { counts: Record<string, number> }) {
  const data = Object.entries(counts)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value, fill: INCIDENT_COLORS[name] ?? COLORS.gray }));
  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-soc-faint">No incidents recorded.</p>;
  }
  return (
    <div className="h-64 w-full" role="img" aria-label="Incident status distribution">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="#0B1020"
            strokeWidth={2}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.fill} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`${value}`, String(name)]} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9AA8C7" }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ResponseActivityChart({ data }: { data: DashboardResponseBucket[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Automated response activity">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#263354" strokeOpacity={0.5} vertical={false} />
          <XAxis
            dataKey="bucket"
            tickFormatter={formatBucket}
            tick={{ fill: "#9AA8C7", fontSize: 10 }}
            axisLine={{ stroke: "#263354" }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis tick={{ fill: "#9AA8C7", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatBucket(String(value))} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9AA8C7" }} />
          <Bar dataKey="succeeded" stackId="a" fill={COLORS.green} name="Succeeded" radius={[0, 0, 0, 0]} />
          <Bar dataKey="simulated" stackId="a" fill={COLORS.amber} name="Simulated" />
          <Bar dataKey="pending" stackId="a" fill={COLORS.low} name="Pending" />
          <Bar dataKey="failed" stackId="a" fill={COLORS.red} name="Failed" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}


const INCIDENT_TREND_COLORS: Record<string, string> = {
  new: "#F59E0B",
  open: "#3B82F6",
  investigating: "#F97316",
  contained: "#8B5CF6",
  resolved: "#10B981",
  closed: "#64748B",
  false_positive: "#94A3B8",
};

export function IncidentTrendChart({
  data,
}: {
  data: Array<Record<string, number | string>>;
}) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-soc-faint">No incident trend data for this period.</p>;
  }
  return (
    <div className="h-64 w-full" role="img" aria-label="Incident trends by status">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#263354" strokeOpacity={0.5} vertical={false} />
          <XAxis
            dataKey="bucket"
            tickFormatter={formatBucket}
            tick={{ fill: "#9AA8C7", fontSize: 10 }}
            axisLine={{ stroke: "#263354" }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis tick={{ fill: "#9AA8C7", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatBucket(String(value))} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9AA8C7" }} />
          {Object.keys(INCIDENT_TREND_COLORS).map((status) => (
            <Bar
              key={status}
              dataKey={status}
              stackId="incidents"
              fill={INCIDENT_TREND_COLORS[status]}
              name={status}
              radius={status === "false_positive" ? [6, 6, 0, 0] : undefined}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

