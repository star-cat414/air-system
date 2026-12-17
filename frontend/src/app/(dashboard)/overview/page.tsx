import { formatTimestamp } from "@/lib/format";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  Ban,
  BellRing,
  Flame,
  Radar,
  ShieldAlert,
  Zap,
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
import { requirePermission } from "@/lib/auth";
import { listStoredAlerts } from "@/services/alerts";
import { isoHoursAgo } from "@/lib/time-range";
import { getDashboardOverview } from "@/services/dashboard";
import { listIncidents } from "@/services/incidents";
import { getLiveSnapshot } from "@/services/network";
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
  { hours: 720, label: "Last 30 days" },
  { hours: 8760, label: "All time" },
] as const;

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
    label: "vs previous period (more events is worse)",
  };
}

async function OverviewDashboard({ rangeHours }: { rangeHours: number }) {
  const rangeStart = isoHoursAgo(rangeHours);
  const [overview, recentAlerts, recentIncidents, rangeAlerts, wazuhHealth, live] = await Promise.all([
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
    getWazuhHealth(),
    getLiveSnapshot(),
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
  const networkVsWeb = [
    { category: "Suricata (network)", count: networkEvents },
    { category: "Nginx / web", count: webEvents },
  ].filter((entry) => entry.count > 0);

  const ipCounts = new Map<string, number>();
  for (const item of rangeAlerts?.items ?? []) {
    if (item.source_ip) ipCounts.set(item.source_ip, (ipCounts.get(item.source_ip) ?? 0) + 1);
  }
  const topAttackerIps = [...ipCounts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const systemStatus = !wazuhHealth
    ? {
        value: "Unknown",
        tone: "amber" as const,
        note: "Wazuh health probe unavailable — see System Health",
      }
    : wazuhHealth.status === "ok"
      ? {
          value: "Operational",
          tone: "green" as const,
          note: "Wazuh connected · database reachable",
        }
      : {
          value: "Degraded",
          tone: "orange" as const,
          note: "One or more integrations need attention — see System Health",
        };

  const primaryIface =
    live?.interfaces.find((iface) => iface.name !== "lo" && iface.ipv4) ??
    live?.interfaces.find((iface) => iface.name !== "lo") ??
    live?.interfaces[0] ??
    null;
  const downMbps = primaryIface?.rx_mbps;
  const upMbps = primaryIface?.tx_mbps;
  const trafficValue =
    downMbps == null && upMbps == null
      ? "N/A"
      : `${downMbps ?? 0} ↓ · ${upMbps ?? 0} ↑ Mbps`;
  const suricataStatus = live?.last_events?.suricata
    ? "Receiving"
    : "Not Connected";
  const nginxStatus = live?.last_events?.nginx ? "Receiving" : "Not Connected";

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
          Updated {formatTimestamp(overview.generated_at)} UTC · real DB data
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total network events"
          value={String(networkEvents)}
          note="Suricata-classified in selected range"
          icon={Radar}
          tone="cyan"
        />
        <StatCard
          label="Total web events"
          value={String(webEvents)}
          note="Nginx / web-classified in selected range"
          icon={Activity}
          tone="violet"
        />
        <StatCard
          label="Total security events"
          value={String(overview.alerts_total)}
          note={`In selected range · ${overview.alerts_previous_total} in previous period`}
          icon={BellRing}
          tone="blue"
          trend={trendFor(overview)}
        />
        <StatCard
          label="Critical incidents"
          value={String(severityCounts.critical)}
          note={`${overview.incidents_active} active incidents · ${overview.incidents_total} total`}
          icon={ShieldAlert}
          tone="red"
        />
        <StatCard
          label="Blocked connections"
          value={String(overview.blocked_ips_active)}
          note="Active project-managed firewall blocks"
          icon={Ban}
          tone="amber"
        />
        <StatCard
          label="Current network traffic"
          value={trafficValue}
          note={primaryIface ? `${primaryIface.name} · live counter deltas` : "Live counters unavailable"}
          icon={Flame}
          tone="orange"
        />
        <StatCard
          label="Wazuh agent status"
          value={systemStatus.value}
          note={systemStatus.note}
          icon={Activity}
          tone={systemStatus.tone}
        />
        <StatCard
          label="Suricata status"
          value={suricataStatus}
          note={live?.last_events?.suricata ? `Last event ${formatTimestamp(live.last_events.suricata)}` : "No stored Suricata events yet"}
          icon={Radar}
          tone={suricataStatus === "Receiving" ? "green" : "amber"}
        />
        <StatCard
          label="Nginx status"
          value={nginxStatus}
          note={live?.last_events?.nginx ? `Last event ${formatTimestamp(live.last_events.nginx)}` : "No stored Nginx events yet"}
          icon={Activity}
          tone={nginxStatus === "Receiving" ? "green" : "amber"}
        />
        <StatCard
          label="Automated responses"
          value={String(overview.responses_succeeded)}
          note={`${overview.responses_simulated} simulated · ${overview.responses_failed} failed in range`}
          icon={Zap}
          tone="green"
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
        <ChartCard title="Network vs web events" subtitle="Suricata-classified vs Nginx/web-classified alerts in range">
          <CategoryBarChart data={networkVsWeb} />
        </ChartCard>
        <ChartCard title="Incident status" subtitle={`${overview.incidents_total} incidents total`}>
          <IncidentStatusDonut counts={overview.incident_status_counts} />
        </ChartCard>
        <ChartCard title="Blocked vs allowed activity" subtitle="Firewall allows are static lab rules; blocks are project-managed">
          <CategoryBarChart
            data={[
              { category: "Blocked IPs (active)", count: overview.blocked_ips_active },
              { category: "Simulated blocks", count: overview.responses_simulated },
              { category: "Failed responses", count: overview.responses_failed },
            ].filter((entry) => entry.count > 0)}
          />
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-soc-text" title={alert.rule_description}>
                      {alert.rule_description}
                    </p>
                    <p className="mt-0.5 font-mono text-[9px] text-soc-faint">
                      {alert.source_ip ?? "—"} · {formatTimestamp(alert.alert_timestamp)}
                    </p>
                  </div>
                  <Link href={`/alerts?alert=${alert.id}`} className="btn btn-secondary shrink-0">
                    Inspect
                  </Link>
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
                  <SeverityBadge severity={incident.severity as never} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-soc-text" title={incident.title}>
                      {incident.incident_number} · {incident.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[9px] text-soc-faint">
                      {incident.status} · {formatTimestamp(incident.created_at)}
                    </p>
                  </div>
                  <Link href={`/incidents/${incident.id}`} className="btn btn-secondary shrink-0">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-5">
        <BackendHealthPanel />
      </div>
    </>
  );
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("alerts:read");
  const params = await searchParams;
  const rawRange = typeof params.range === "string" ? Number.parseFloat(params.range) : 168;
  const rangeHours = [0.25, 1, 24, 168, 720, 8760].includes(rawRange) ? rawRange : 168;

  return (
    <>
      <PageHeader
        eyebrow="SOC console"
        title="Security Overview"
        description="Live posture: network and web events, incidents, blocks and response activity."
        badge="Real backend data"
      />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <OverviewDashboard rangeHours={rangeHours} />
      </Suspense>
      <Suspense fallback={<BackendHealthSkeleton />}>
        <span className="hidden" aria-hidden="true" />
      </Suspense>
    </>
  );
}
