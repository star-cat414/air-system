import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Activity, Network, ShieldAlert, Users } from "lucide-react";

import { SeverityBadge } from "@/components/badges";
import { CategoryBarChart, SeverityDonut } from "@/components/charts";
import { ChartCard } from "@/components/chart-card";
import { MetricCard } from "@/components/metric-card";
import { PageHeader } from "@/components/page-header";
import { ErrorState, TableSkeleton } from "@/components/state-panels";
import { requirePermission } from "@/lib/auth";
import { isoHoursAgo } from "@/lib/time-range";
import { listStoredAlerts } from "@/services/alerts";
import type { StoredAlertSummary } from "@/types";

export const metadata: Metadata = {
  title: "Network Monitoring",
};

type SearchParams = Record<string, string | string[] | undefined>;

const RANGE_OPTIONS = [
  { value: "15m", label: "Last 15 minutes", hours: 0.25 },
  { value: "1h", label: "Last 1 hour", hours: 1 },
  { value: "24h", label: "Last 24 hours", hours: 24 },
  { value: "7d", label: "Last 7 days", hours: 168 },
] as const;

const inputClass =
  "rounded-lg border border-soc-line bg-soc-raised px-3 py-2 text-xs text-soc-text focus:border-soc-accent/40 focus:outline-none";
const labelClass =
  "mb-1.5 block font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint";
const submitClass =
  "rounded-lg border border-soc-accent/25 bg-soc-accent/[0.08] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:border-soc-accent/40 hover:bg-soc-accent/10";

function single(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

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

function topCounts(
  items: StoredAlertSummary[],
  pick: (item: StoredAlertSummary) => string | null,
  limit = 8,
): Array<{ category: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = pick(item);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

async function NetworkDashboard({ params }: { params: SearchParams }) {
  const rangeKey = single(params, "range") ?? "24h";
  const range = RANGE_OPTIONS.find((option) => option.value === rangeKey) ??
    RANGE_OPTIONS[2];
  const sourceIp = single(params, "source_ip");
  const protocol = single(params, "protocol")?.toUpperCase();
  const levelRaw = single(params, "level");
  const ruleLevelMin = levelRaw && ["12", "8", "4"].includes(levelRaw)
    ? Number.parseInt(levelRaw, 10)
    : undefined;
  const startTime = isoHoursAgo(range.hours);

  const data = await listStoredAlerts({
    source_type: "suricata",
    start_time: startTime,
    source_ip: sourceIp,
    protocol,
    rule_level_min: ruleLevelMin,
    page: 1,
    page_size: 100,
    sort_by: "alert_timestamp",
    sort_order: "desc",
  });

  if (!data) {
    return (
      <ErrorState
        title="Network events are unavailable"
        message="Stored Suricata-sourced alerts could not be loaded from the control plane. Suricata itself runs on the Ubuntu lab host and forwards to Wazuh."
      />
    );
  }

  const severityCounts = {
    critical: data.severity_counts.critical ?? 0,
    high: data.severity_counts.high ?? 0,
    medium: data.severity_counts.medium ?? 0,
    low: data.severity_counts.low ?? 0,
  };
  const uniqueIps = new Set(
    data.items.map((item) => item.source_ip).filter(Boolean),
  ).size;
  const protocolData = topCounts(data.items, (item) =>
    item.protocol ? item.protocol.toUpperCase() : null,
  );

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Network events (Suricata)"
          value={String(data.total)}
          note={`${range.label} · matching filters`}
          icon={Network}
          tone="cyan"
        />
        <MetricCard
          label="Critical + high"
          value={String(severityCounts.critical + severityCounts.high)}
          note={`${severityCounts.critical} critical · ${severityCounts.high} high`}
          icon={ShieldAlert}
          tone="red"
        />
        <MetricCard
          label="Unique source IPs"
          value={String(uniqueIps)}
          note="In the latest 100 matching events"
          icon={Users}
          tone="amber"
        />
        <MetricCard
          label="Telemetry status"
          value={data.total > 0 ? "Receiving" : "Not Connected"}
          note="Suricata → Wazuh Agent/Manager/Indexer → PostgreSQL"
          icon={Activity}
          tone={data.total > 0 ? "green" : "amber"}
        />
      </div>

      <section className="soc-panel mt-5 p-4" aria-labelledby="network-filters-title">
        <h3 id="network-filters-title" className="text-sm font-semibold text-soc-text">
          Filters
        </h3>
        <form method="get" action="/network" className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div>
            <label htmlFor="net-range" className={labelClass}>Time range</label>
            <select id="net-range" name="range" className={inputClass} defaultValue={range.value}>
              {RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="net-level" className={labelClass}>Minimum severity</label>
            <select id="net-level" name="level" className={inputClass} defaultValue={levelRaw ?? ""}>
              <option value="">All severities</option>
              <option value="12">Critical</option>
              <option value="8">High and above</option>
              <option value="4">Medium and above</option>
            </select>
          </div>
          <div>
            <label htmlFor="net-protocol" className={labelClass}>Protocol</label>
            <input id="net-protocol" name="protocol" className={inputClass} placeholder="TCP / UDP / ICMP" defaultValue={protocol ?? ""} />
          </div>
          <div>
            <label htmlFor="net-source-ip" className={labelClass}>Source IP</label>
            <input id="net-source-ip" name="source_ip" className={inputClass} placeholder="192.168.1.22" defaultValue={sourceIp ?? ""} />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className={submitClass}>Apply filters</button>
            <Link href="/network" className="text-[11px] text-soc-muted hover:text-soc-text">Clear</Link>
          </div>
        </form>
      </section>

      {data.total === 0 ? (
        <section className="soc-panel mt-5 p-6 text-center" role="status">
          <Network className="mx-auto size-8 text-soc-faint" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-soc-text">No Suricata telemetry in this window</h3>
          <p className="mx-auto mt-1 max-w-xl text-xs leading-5 text-soc-muted">
            No alerts classified with source <span className="font-mono text-soc-text">suricata</span> are stored for
            the selected filters. This page never shows fabricated traffic — run authorized lab traffic from Kali,
            confirm Suricata eve.json is collected by the Wazuh agent, then ingest or wait for scheduled sync.
          </p>
        </section>
      ) : (
        <>
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <ChartCard title="Events by protocol" subtitle="Latest 100 matching events">
              <CategoryBarChart data={protocolData} />
            </ChartCard>
            <ChartCard title="Severity distribution" subtitle="Selected filters">
              <SeverityDonut counts={severityCounts} />
            </ChartCard>
          </div>

          <section className="soc-panel mt-5 overflow-hidden" aria-labelledby="network-events-title">
            <div className="border-b border-soc-line px-4 py-3">
              <h3 id="network-events-title" className="text-sm font-semibold text-soc-text">
                Live network events
              </h3>
              <p className="mt-0.5 text-[11px] text-soc-faint">
                Newest first · {data.total} matching stored events
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-soc-raised font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Timestamp (UTC)</th>
                    <th scope="col" className="px-4 py-3 font-medium">Source IP</th>
                    <th scope="col" className="px-4 py-3 font-medium">Destination IP</th>
                    <th scope="col" className="px-4 py-3 font-medium">Protocol</th>
                    <th scope="col" className="px-4 py-3 font-medium">Attack type</th>
                    <th scope="col" className="px-4 py-3 font-medium">Severity</th>
                    <th scope="col" className="px-4 py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-soc-line/70">
                  {data.items.map((item) => (
                    <tr key={item.id} className="align-top transition hover:bg-soc-raised/60">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-faint">
                        {formatTimestamp(item.alert_timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-text">
                        {item.source_ip ?? "—"}
                        {item.source_port != null ? (
                          <span className="text-soc-faint">:{item.source_port}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                        {item.destination_ip ?? "—"}
                        {item.destination_port != null ? (
                          <span className="text-soc-faint">:{item.destination_port}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase text-soc-muted">
                        {item.protocol ?? "—"}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs text-soc-muted">
                        <span className="block truncate" title={item.rule_description}>
                          {item.alert_category ?? item.rule_description}
                        </span>
                        <span className="mt-0.5 block font-mono text-[9px] text-soc-faint">
                          rule {item.rule_id} · {item.agent_name ?? "unknown agent"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <SeverityBadge severity={item.severity} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          href={`/alerts?alert=${item.id}`}
                          className="text-[11px] font-medium text-soc-accent hover:text-soc-text"
                        >
                          Inspect →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

export default async function NetworkPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("alerts:read");
  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Network security"
        title="Network Monitoring"
        description="Suricata IDS events collected by the Wazuh agent and stored in PostgreSQL. Port scans, suspicious connections and protocol anomalies appear here as real stored alerts."
        badge="Suricata → Wazuh → SOC"
      />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <NetworkDashboard params={params} />
      </Suspense>
    </>
  );
}
