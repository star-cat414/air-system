import { formatTimestamp } from "@/lib/format";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Activity,
  Ban,
  BellRing,
  Radar,
  ShieldAlert,
} from "lucide-react";

import { ChartCard } from "@/components/chart-card";
import {
  CategoryBarChart,
  NetworkTrafficOverviewChart,
  SecurityActivityChart,
  SeverityDonut,
  type OverviewTrafficPoint,
} from "@/components/charts";
import { ErrorState, TableSkeleton } from "@/components/state-panels";
import { OverviewLiveShell } from "@/components/overview-live-shell";
import { SecurityStatCard } from "@/components/security-stat-card";
import { requirePermission } from "@/lib/auth";
import { listStoredAlerts } from "@/services/alerts";
import { getDashboardOverview } from "@/services/dashboard";
import { getFirewallHealth } from "@/services/firewall";
import { getLatencyOverview, getLiveSnapshot, getTimeseries } from "@/services/network";
import { getSystemHealth } from "@/services/system";
import { getWazuhHealth } from "@/services/wazuh";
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

function trendFor(overview: DashboardOverview) {
  if (overview.alerts_trend_pct === null) return null;
  return {
    value: `${Math.abs(overview.alerts_trend_pct)}%`,
    direction:
      overview.alerts_trend_pct > 0
        ? ("up" as const)
        : overview.alerts_trend_pct < 0
          ? ("down" as const)
          : ("flat" as const),
    label: "vs previous period",
  };
}

function trafficPointsFromSeries(
  live: Awaited<ReturnType<typeof getLiveSnapshot>>,
  timeseries: Awaited<ReturnType<typeof getTimeseries>>,
): OverviewTrafficPoint[] {
  void timeseries;
  if (!live?.interfaces.length) return [];
  const primary =
    live.interfaces.find((iface) => iface.name !== "lo" && iface.ipv4) ??
    live.interfaces.find((iface) => iface.name !== "lo") ??
    live.interfaces[0];
  if (!primary || !live?.sampled_at) {
    // Snapshot counters are cumulative; do not fabricate a historical series
    // from one reading. The live Network Center owns the rolling chart.
    return [];
  }
  return [
    {
      bucket: live.sampled_at,
      inbound: primary.rx_mbps,
      outbound: primary.tx_mbps,
    },
  ];
}

async function OverviewDashboard({ rangeHours }: { rangeHours: number }) {
  const [overview, recentAlerts, latency, live, wazuhHealth, systemHealth, firewallHealth, trafficSeries] =
    await Promise.all([
      getDashboardOverview(rangeHours),
      listStoredAlerts({
        page: 1,
        page_size: 8,
        sort_by: "alert_timestamp",
        sort_order: "desc",
      }),
      getLatencyOverview(rangeHours),
      getLiveSnapshot(),
      getWazuhHealth(),
      getSystemHealth(),
      getFirewallHealth(),
      getTimeseries(rangeHours),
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
  const networkEvents = categoryCount("Suricata");
  const webEvents = categoryCount("Nginx / Web") + categoryCount("Web Attacks");
  const topAttackerIps = (overview.top_source_ips ?? []).map((entry) => ({
    category: entry.source_ip,
    count: entry.count,
  }));
  const sourceSeries = (overview.source_timeseries ?? []).map((point) => ({
    bucket: point.bucket,
    network: point.network,
    web: point.web,
    other: point.other,
  }));
  const trafficPoints = trafficPointsFromSeries(live, trafficSeries);
  const lastUpdated = formatTimestamp(overview.generated_at);

  return (
    <OverviewLiveShell
      lastUpdated={lastUpdated}
      ranges={RANGES}
      rangeHours={rangeHours}
      latency={latency}
      recentAlerts={recentAlerts?.items ?? []}
      health={systemHealth}
      wazuh={wazuhHealth}
      firewall={firewallHealth}
      live={live}
      stats={(
                <section aria-labelledby="overview-stats-title" className="mt-5">
                  <h3 id="overview-stats-title" className="sr-only">Key security statistics</h3>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
                    <SecurityStatCard
                      label="Total Security Events"
                      value={String(overview.alerts_total)}
                      note={`${overview.alerts_previous_total.toLocaleString()} in previous period`}
                      icon={BellRing}
                      tone="blue"
                      href="/alerts"
                      trend={trendFor(overview)}
                    />
                    <SecurityStatCard
                      label="Critical Alerts"
                      value={String(severityCounts.critical)}
                      note="Highest severity requiring review"
                      icon={ShieldAlert}
                      tone="red"
                      href="/alerts?severity=critical"
                    />
                    <SecurityStatCard
                      label="Network Threats"
                      value={String(networkEvents)}
                      note="Suricata-classified events"
                      icon={Radar}
                      tone="cyan"
                      href="/network"
                    />
                    <SecurityStatCard
                      label="Web Attacks"
                      value={String(webEvents)}
                      note="Nginx and web-classified events"
                      icon={Activity}
                      tone="violet"
                      href="/web-security"
                    />
                    <SecurityStatCard
                      label="Blocked Connections"
                      value={String(overview.blocked_ips_active)}
                      note="Active project-managed blocks"
                      icon={Ban}
                      tone="amber"
                      href="/firewall"
                    />
                    <SecurityStatCard
                      label="Active Incidents"
                      value={String(overview.incidents_active)}
                      note={`${overview.incidents_total.toLocaleString()} total incidents`}
                      icon={ShieldAlert}
                      tone="orange"
                      href="/incidents"
                    />
                  </div>
                </section>
      )}
      analytics={(
                <section aria-labelledby="overview-analytics-title" className="mt-5">
                  <h3 id="overview-analytics-title" className="sr-only">Security activity analytics</h3>
                  <div className="grid gap-4 xl:grid-cols-2">
                    <ChartCard title="Security Events Over Time" subtitle="Network and web events in the selected range">
                      <SecurityActivityChart data={sourceSeries} />
                    </ChartCard>
                    <ChartCard title="Attack Severity Distribution" subtitle="Correlated alert severity in the selected range">
                      <SeverityDonut counts={severityCounts} />
                    </ChartCard>
                    <ChartCard title="Network Traffic Overview" subtitle="Current counter rates from the Ubuntu interface">
                      <NetworkTrafficOverviewChart data={trafficPoints} />
                    </ChartCard>
                    <ChartCard title="Top Attacking IP Addresses" subtitle="Most frequently observed source IPs in range">
                      <CategoryBarChart data={topAttackerIps} />
                    </ChartCard>
                  </div>
                </section>
      )}
    />
  );
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("alerts:read");
  const params = await searchParams;
  const rawRange = typeof params.range === "string" ? Number.parseFloat(params.range) : 24;
  const rangeHours = [0.25, 1, 24, 168].includes(rawRange) ? rawRange : 24;

  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <OverviewDashboard rangeHours={rangeHours} />
    </Suspense>
  );
}
