import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  BellRing,
  Clock,
  Flame,
  ShieldAlert,
} from "lucide-react";

import {
  BackendHealthPanel,
  BackendHealthSkeleton,
} from "@/components/backend-health-panel";
import { SeverityBadge } from "@/components/badges";
import {
  AlertsTrendChart,
  CategoryBarChart,
  IncidentStatusDonut,
  ResponseActivityChart,
  SeverityDonut,
} from "@/components/charts";
import { ChartCard } from "@/components/chart-card";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ErrorState, TableSkeleton } from "@/components/state-panels";
import { listStoredAlerts } from "@/services/alerts";
import { isoHoursAgo } from "@/lib/time-range";
import { getDashboardOverview } from "@/services/dashboard";
import { listIncidents } from "@/services/incidents";
import type { DashboardOverview } from "@/types";

export const metadata: Metadata = {
  title: "Overview",
};

type SearchParams = Record<string, string | string[] | undefined>;

const RANGES = [
  { hours: 0.25, label: "Last 15 minutes" },
  { hours: 1, label: "Last 1 hour" },
  { hours: 24, label: "Last 24 hours" },
  { hours: 168, label: "Last 7 days" },
] as const;

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      }).format(date);
}

function trendFor(overview: DashboardOverview) {
  if (overview.alerts_trend_pct === null) {
    return null;
  }
  return {
    value: `${Math.abs(overview.alerts_trend_pct)}%`,
    direction:
      overview.alerts_trend_pct > 0
        ? ("up" as const)
        : overview.alerts_trend_pct < 0
          ? ("down" as const)
          : ("flat" as const),
    label: "vs previous period (more alerts is worse)",
  };
}

async function OverviewDashboard({ rangeHours }: { rangeHours: number }) {
  const rangeStart = isoHoursAgo(rangeHours);
  const [overview, recentAlerts, recentIncidents, rangeAlerts] = await Promise.all([
    getDashboardOverview(rangeHours),
    listStoredAlerts({ page: 1, page_size: 6, sort_by: "alert_timestamp", sort_order: "desc" }),
    listIncidents({ page: 1, page_size: 6, sort_by: "created_at", sort_order: "desc" }),
    listStoredAlerts({
      start_time: rangeStart,
      page: 1,
      page_size: 100,
      sort_by: "alert_timestamp",
      sort_order: "desc",
    }),
  ]);

  if (!overview) {
    return (
      <ErrorState
        title="Dashboard data is unavailable"
        message="The control-plane API could not be reached, or the overview aggregation failed. All statistics on this page come from PostgreSQL through FastAPI — nothing is fabricated."
      />
    );
  }

  const severityCounts = {
    critical: overview.severity_counts.critical ?? 0,
    high: overview.severity_counts.high ?? 0,
    medium: overview.severity_counts.medium ?? 0,
    low: overview.severity_counts.low ?? 0,
  };

  const categoryCount = (label: string) =>
    overview.categories.find((entry) => entry.category === label)?.count ?? 0;
  const networkThreats = categoryCount("Suricata");
  const webAttacks = categoryCount("Nginx / Web") + categoryCount("Web Attacks");
  const networkVsWeb = [
    { category: "Suricata (network)", count: networkThreats },
    { category: "Nginx / web", count: webAttacks },
  ].filter((entry) => entry.count > 0);

  const ipCounts = new Map<string, number>();
  for (const item of rangeAlerts?.items ?? []) {
    if (item.source_ip) ipCounts.set(item.source_ip, (ipCounts.get(item.source_ip) ?? 0) + 1);
  }
  const topAttackerIps = [...ipCounts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Time range">
        {RANGES.map((range) => (
          <Link
            key={range.hours}
            href={`/overview?range=${range.hours}`}
            aria-current={range.hours === rangeHours ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              range.hours === rangeHours
                ? "border-soc-accent/40 bg-gradient-to-r from-blue-500/20 to-violet-500/20 text-soc-text"
                : "border-soc-line bg-soc-panel text-soc-muted hover:border-soc-line-strong hover:text-soc-text"
            }`}
          >
            {range.label}
          </Link>
        ))}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-soc-faint">
          Generated {formatTimestamp(overview.generated_at)} UTC · real DB data
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total security events"
          value={String(overview.alerts_total)}
          note={`In selected range · ${overview.alerts_previous_total} in previous period`}
          icon={BellRing}
          gradient="from-blue-500 to-violet-500"
          trend={trendFor(overview)}
        />
        <StatCard
          label="Critical alerts"
          value={String(severityCounts.critical)}
          note="Highest severity — immediate review"
          icon={ShieldAlert}
          gradient="from-red-500 to-orange-400"
        />
        <StatCard
          label="High severity alerts"
          value={String(severityCounts.high)}
          note="Requires analyst investigation"
          icon={ShieldAlert}
          gradient="from-orange-500 to-amber-400"
        />
        <StatCard
          label="Medium severity alerts"
          value={String(severityCounts.medium)}
          note={`${severityCounts.low} low-severity events in range`}
          icon={BellRing}
          gradient="from-amber-500 to-yellow-400"
        />
        <StatCard
          label="Active network threats"
          value={String(networkThreats)}
          note="Suricata-classified alerts in range"
          icon={ShieldAlert}
          gradient="from-cyan-500 to-blue-500"
        />
        <StatCard
          label="Web attack attempts"
          value={String(webAttacks)}
          note="Nginx / web-classified alerts in range"
          icon={ShieldAlert}
          gradient="from-violet-500 to-fuchsia-400"
        />
        <StatCard
          label="Blocked IP addresses"
          value={String(overview.blocked_ips_active)}
          note="Active project-managed blocks"
          icon={Flame}
          gradient="from-orange-500 to-amber-400"
        />
        <StatCard
          label="Active incidents"
          value={String(overview.incidents_active)}
          note={`${overview.incidents_total} incidents total · ${overview.pending_approvals} pending approvals`}
          icon={Clock}
          gradient="from-blue-500 to-cyan-400"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,0.9fr)]">
        <ChartCard
          title="Security alerts over time"
          subtitle={`${
            rangeHours <= 1
              ? "15-minute"
              : rangeHours <= 48
                ? "Hourly"
                : "Daily"
          } buckets · stacked by severity`}
        >
          <AlertsTrendChart data={overview.timeseries} />
        </ChartCard>
        <ChartCard title="Alert severity distribution" subtitle="Selected range">
          <SeverityDonut counts={severityCounts} />
        </ChartCard>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <ChartCard title="Top attacking IP addresses" subtitle="Source IPs in the latest 100 alerts of the selected range">
          <CategoryBarChart data={topAttackerIps} />
        </ChartCard>
        <ChartCard title="Network vs web attacks" subtitle="Suricata-classified vs Nginx/web-classified alerts in range">
          <CategoryBarChart data={networkVsWeb} />
        </ChartCard>
        <ChartCard title="Incident status" subtitle={`${overview.incidents_total} incidents total`}>
          <IncidentStatusDonut counts={overview.incident_status_counts} />
        </ChartCard>
        <ChartCard title="Automated response activity" subtitle="Block/unblock executions in range">
          <ResponseActivityChart data={overview.response_activity} />
        </ChartCard>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="soc-panel overflow-hidden" aria-labelledby="recent-alerts-title">
          <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
            <BellRing className="size-4 text-soc-accent" aria-hidden="true" />
            <h3 id="recent-alerts-title" className="text-sm font-semibold text-soc-text">Recent alerts</h3>
            <Link href="/alerts" className="ml-auto text-[11px] text-soc-accent hover:text-soc-text">
              Open alerts →
            </Link>
          </div>
          {!recentAlerts || recentAlerts.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-soc-faint">
              {recentAlerts ? "No alerts stored yet." : "Recent alerts are unavailable."}
            </p>
          ) : (
            <ul className="divide-y divide-soc-line/70">
              {recentAlerts.items.map((alert) => (
                <li key={alert.id} className="flex items-center gap-3 px-4 py-3">
                  <SeverityBadge severity={alert.severity} />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/alerts?alert=${alert.id}`}
                      className="block truncate text-xs font-medium text-soc-text hover:text-soc-accent"
                    >
                      {alert.rule_description}
                    </Link>
                    <span className="mt-0.5 block font-mono text-[9px] text-soc-faint">
                      {alert.source_ip ?? "—"} · rule {alert.rule_id} · {formatTimestamp(alert.alert_timestamp)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="soc-panel overflow-hidden" aria-labelledby="recent-incidents-title">
          <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
            <ShieldAlert className="size-4 text-soc-accent" aria-hidden="true" />
            <h3 id="recent-incidents-title" className="text-sm font-semibold text-soc-text">Recent incidents</h3>
            <Link href="/incidents" className="ml-auto text-[11px] text-soc-accent hover:text-soc-text">
              Open incidents →
            </Link>
          </div>
          {!recentIncidents || recentIncidents.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-soc-faint">
              {recentIncidents ? "No incidents created yet." : "Recent incidents are unavailable."}
            </p>
          ) : (
            <ul className="divide-y divide-soc-line/70">
              {recentIncidents.items.map((incident) => (
                <li key={incident.id} className="flex items-center gap-3 px-4 py-3">
                  <SeverityBadge severity={incident.severity} />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/incidents/${incident.id}`}
                      className="block truncate text-xs font-medium text-soc-text hover:text-soc-accent"
                    >
                      {incident.incident_number ?? incident.title}
                    </Link>
                    <span className="mt-0.5 block font-mono text-[9px] text-soc-faint">
                      {incident.status} · {incident.assigned_user?.username ?? "unassigned"} ·{" "}
                      {formatTimestamp(incident.created_at)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-5">
        <Suspense fallback={<BackendHealthSkeleton />}>
          <BackendHealthPanel />
        </Suspense>
      </div>
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-32 rounded-xl border border-soc-line bg-soc-panel/60" />
        ))}
      </div>
      <div className="h-80 rounded-xl border border-soc-line bg-soc-panel/60" />
      <TableSkeleton rows={4} />
    </div>
  );
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const rawRange = typeof params.range === "string" ? Number.parseFloat(params.range) : 24;
  const rangeHours = [0.25, 1, 24, 168].includes(rawRange) ? rawRange : 24;

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Security operations overview"
        description="Live posture from PostgreSQL through FastAPI: alerts, incidents, firewall blocks and automated responses."
        badge="SOC dashboard"
        action={
          <Link
            href="/system-health"
            className="inline-flex items-center gap-2 rounded-lg border border-soc-accent/25 bg-soc-accent/[0.07] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:border-soc-accent/40 hover:bg-soc-accent/10"
          >
            System health
          </Link>
        }
      />
      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewDashboard rangeHours={rangeHours} />
      </Suspense>
    </>
  );
}
