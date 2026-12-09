import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  BellRing,
  CircleDashed,
  Database,
  Radar,
  ShieldAlert,
} from "lucide-react";

import { AlertIngestButton } from "@/components/alert-ingest-button";
import { MetricCard } from "@/components/metric-card";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import {
  getIngestionStatus,
  getStoredAlert,
  listStoredAlerts,
  type StoredAlertQuery,
} from "@/services/alerts";
import { getWazuhHealth } from "@/services/wazuh";
import type { StoredAlertDetail, WazuhSeverity } from "@/types";

export const metadata: Metadata = {
  title: "Alerts",
};

type SearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 20;

const severityStyles: Record<WazuhSeverity, string> = {
  critical: "border-red-400/30 bg-red-500/10 text-red-400",
  high: "border-orange-400/30 bg-orange-500/10 text-orange-300",
  medium: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
  low: "border-blue-400/30 bg-blue-500/10 text-blue-300",
};

function single(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  if (typeof value === "string" && value.trim() !== "") {
    return value.trim();
  }
  return undefined;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

function toIsoParam(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function severityRange(severity: string | undefined): [number, number] | null {
  switch (severity) {
    case "critical":
      return [12, 15];
    case "high":
      return [8, 11];
    case "medium":
      return [4, 7];
    case "low":
      return [0, 3];
    default:
      return null;
  }
}

function parsePage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

const QUERY_KEYS = [
  "severity",
  "start_time",
  "end_time",
  "source_ip",
  "destination_ip",
  "agent_name",
  "protocol",
  "status",
  "source_type",
  "category",
  "alert",
  "page",
] as const;

function hrefWith(
  params: SearchParams,
  overrides: Record<string, string | undefined>,
): string {
  const search = new URLSearchParams();
  for (const key of QUERY_KEYS) {
    const value = single(params, key);
    if (value) {
      search.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      search.delete(key);
    } else {
      search.set(key, value);
    }
  }
  const serialized = search.toString();
  return serialized ? `/alerts?${serialized}` : "/alerts";
}

function endpoint(value: string | null, port: number | null): string {
  if (!value) {
    return "—";
  }
  return port ? `${value}:${port}` : value;
}

const inputClass =
  "w-full rounded-lg border border-soc-line bg-black/20 px-3 py-2 text-xs text-soc-text focus:border-soc-accent/40 focus:outline-none";
const labelClass =
  "mb-1.5 block font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint";

function AlertDetailPanel({
  detail,
  closeHref,
}: {
  detail: StoredAlertDetail;
  closeHref: string;
}) {
  const fields: Array<[string, string]> = [
    ["Timestamp (UTC)", formatTimestamp(detail.alert_timestamp)],
    ["Severity", `${detail.severity} · level ${detail.rule_level}`],
    ["Rule ID", detail.rule_id],
    ["Status", detail.status],
    ["Source type", detail.source_type ?? "—"],
    ["Category", detail.alert_category ?? "—"],
    ["Decoder", detail.decoder_name ?? "—"],
    ["Manager", detail.manager_name ?? "—"],
    ["Agent", detail.agent_name ?? "—"],
    ["Source", endpoint(detail.source_ip, detail.source_port)],
    ["Destination", endpoint(detail.destination_ip, detail.destination_port)],
    ["Protocol", detail.protocol ?? "—"],
    ["Rule groups", detail.rule_groups.join(", ") || "—"],
    ["Wazuh alert ID", detail.wazuh_alert_id ?? "—"],
  ];
  if (detail.http_method || detail.http_status_code || detail.request_path) {
    fields.push(
      ["HTTP method", detail.http_method ?? "—"],
      ["HTTP status", detail.http_status_code ? String(detail.http_status_code) : "—"],
      ["Request path", detail.request_path ?? "—"],
    );
  }

  return (
    <>
      <Link
        href={closeHref}
        aria-label="Close alert detail"
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
      />
      <aside
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col overflow-y-auto border-l border-soc-line-strong bg-soc-panel shadow-2xl"
        aria-labelledby="alert-detail-title"
      >
        <div className="sticky top-0 flex items-center gap-2 border-b border-soc-line bg-soc-panel/95 px-4 py-3 backdrop-blur">
          <Radar className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="alert-detail-title" className="text-sm font-semibold text-soc-text">
            Alert detail
          </h3>
          <Link
            href={closeHref}
            className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint hover:text-soc-text"
          >
            Close ✕
          </Link>
        </div>
        <div className="px-4 py-4">
          <p className="text-sm font-medium text-soc-text">{detail.rule_description}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                {label}
              </dt>
              <dd className="mt-1 break-words text-xs text-soc-text">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
          Original Wazuh JSON
        </p>
        <pre className="mt-2 max-h-96 overflow-auto rounded-lg border border-soc-line bg-black/30 p-3 text-[10px] leading-5 text-soc-muted">
          {JSON.stringify(detail.raw_alert, null, 2)}
        </pre>
        </div>
      </aside>
    </>
  );
}

async function AlertsDashboard({
  params,
}: {
  params: SearchParams;
}) {
  const severity = single(params, "severity");
  const range = severityRange(severity);
  const page = parsePage(single(params, "page"));
  const detailId = single(params, "alert");

  const query: StoredAlertQuery = {
    start_time: toIsoParam(single(params, "start_time")),
    end_time: toIsoParam(single(params, "end_time")),
    rule_level_min: range ? range[0] : undefined,
    rule_level_max: range ? range[1] : undefined,
    source_ip: single(params, "source_ip"),
    destination_ip: single(params, "destination_ip"),
    agent_name: single(params, "agent_name"),
    protocol: single(params, "protocol"),
    status: single(params, "status"),
    source_type: single(params, "source_type"),
    category: single(params, "category"),
    page,
    page_size: PAGE_SIZE,
    sort_by: "alert_timestamp",
    sort_order: "desc",
  };

  const [alerts, ingestion, health, detail] = await Promise.all([
    listStoredAlerts(query),
    getIngestionStatus(),
    getWazuhHealth(),
    detailId ? getStoredAlert(detailId) : Promise.resolve(null),
  ]);

  if (!alerts) {
    return (
      <section className="soc-panel p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-amber/20 bg-soc-amber/10 text-soc-amber">
            <CircleDashed className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-soc-text">
              Stored alerts are unavailable
            </h3>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-soc-muted">
              The control-plane API could not be reached, or the stored-alert query
              failed. FastAPI remains the only component allowed to read PostgreSQL
              and contact Wazuh.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const counts = alerts.severity_counts;
  const connected = health?.status === "ok";
  const hasActiveFilters = QUERY_KEYS.some(
    (key) => key !== "page" && key !== "alert" && single(params, key),
  );

  return (
    <>
      <div
        className={`mb-5 flex flex-col gap-2 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
          connected
            ? "border-soc-green/20 bg-soc-green/[0.06]"
            : "border-soc-amber/20 bg-soc-amber/[0.06]"
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border ${
              connected
                ? "border-soc-green/25 bg-soc-green/10 text-soc-green"
                : "border-soc-amber/25 bg-soc-amber/10 text-soc-amber"
            }`}
          >
            <Radar className="size-3.5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-medium text-soc-text">
              {connected
                ? "Wazuh is reachable from FastAPI"
                : "Wazuh is disconnected or degraded"}
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-soc-muted">
              {ingestion?.status
                ? `Latest ingestion: ${ingestion.status} · ${ingestion.inserted ?? 0} inserted · ${ingestion.duplicates ?? 0} duplicates · ${ingestion.invalid ?? 0} invalid`
                : "No ingestion run has been recorded yet."}
              {ingestion?.error_summary
                ? ` · Last error: ${ingestion.error_summary}`
                : ""}
            </p>
          </div>
        </div>
        <span className="shrink-0 self-start rounded-full border border-soc-line-strong bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-muted sm:self-center">
          {ingestion?.running ? "Ingesting" : connected ? "Connected" : "Disconnected"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Total stored alerts"
          value={String(alerts.total)}
          note="Normalized alerts persisted in PostgreSQL"
          icon={BellRing}
          tone="cyan"
        />
        <MetricCard
          label="Critical"
          value={String(counts.critical ?? 0)}
          note="Wazuh rule level 12–15"
          icon={ShieldAlert}
          tone="red"
        />
        <MetricCard
          label="High"
          value={String(counts.high ?? 0)}
          note="Wazuh rule level 8–11"
          icon={Radar}
          tone="amber"
        />
        <MetricCard
          label="Medium"
          value={String(counts.medium ?? 0)}
          note="Wazuh rule level 4–7"
          icon={Database}
          tone="cyan"
        />
        <MetricCard
          label="Low"
          value={String(counts.low ?? 0)}
          note="Wazuh rule level 0–3"
          icon={CircleDashed}
          tone="cyan"
        />
        <MetricCard
          label="Last successful ingestion"
          value={formatTimestamp(ingestion?.last_successful_sync_at)}
          note={
            ingestion?.trigger
              ? `Trigger: ${ingestion.trigger}`
              : "No successful run recorded"
          }
          icon={Activity}
          tone={ingestion?.last_successful_sync_at ? "green" : "amber"}
        />
      </div>

      <section className="soc-panel mt-5 p-4" aria-labelledby="alert-filters-title">
        <h3 id="alert-filters-title" className="text-sm font-semibold text-soc-text">
          Filter stored alerts
        </h3>
        <form method="get" action="/alerts" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label htmlFor="severity" className={labelClass}>Severity</label>
            <select id="severity" name="severity" defaultValue={severity ?? ""} className={inputClass}>
              <option value="">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label htmlFor="status" className={labelClass}>Status</label>
            <select id="status" name="status" defaultValue={single(params, "status") ?? ""} className={inputClass}>
              <option value="">All statuses</option>
              <option value="new">New</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="triaged">Triaged</option>
              <option value="closed">Closed</option>
              <option value="false_positive">False positive</option>
            </select>
          </div>
          <div>
            <label htmlFor="source_type" className={labelClass}>Source type</label>
            <select id="source_type" name="source_type" defaultValue={single(params, "source_type") ?? ""} className={inputClass}>
              <option value="">All sources</option>
              <option value="suricata">Suricata</option>
              <option value="nginx">Nginx</option>
              <option value="wazuh">Wazuh</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
          <div>
            <label htmlFor="category" className={labelClass}>Category</label>
            <select id="category" name="category" defaultValue={single(params, "category") ?? ""} className={inputClass}>
              <option value="">All categories</option>
              <option value="suricata">Suricata</option>
              <option value="nginx">Nginx / Web</option>
              <option value="authentication">Authentication</option>
              <option value="brute">Brute force</option>
              <option value="scan">Port scanning</option>
              <option value="malware">Malware</option>
            </select>
          </div>
          <div>
            <label htmlFor="protocol" className={labelClass}>Protocol</label>
            <input id="protocol" name="protocol" type="text" placeholder="tcp / udp / http" defaultValue={single(params, "protocol") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="start_time" className={labelClass}>From (UTC)</label>
            <input id="start_time" name="start_time" type="datetime-local" defaultValue={single(params, "start_time") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="end_time" className={labelClass}>To (UTC)</label>
            <input id="end_time" name="end_time" type="datetime-local" defaultValue={single(params, "end_time") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="source_ip" className={labelClass}>Source IP</label>
            <input id="source_ip" name="source_ip" type="text" placeholder="203.0.113.50" defaultValue={single(params, "source_ip") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="destination_ip" className={labelClass}>Destination IP</label>
            <input id="destination_ip" name="destination_ip" type="text" placeholder="192.168.56.10" defaultValue={single(params, "destination_ip") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="agent_name" className={labelClass}>Agent</label>
            <input id="agent_name" name="agent_name" type="text" placeholder="ubuntu-agent" defaultValue={single(params, "agent_name") ?? ""} className={inputClass} />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-lg border border-soc-accent/25 bg-soc-accent/[0.08] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:border-soc-accent/40 hover:bg-soc-accent/10"
            >
              Apply filters
            </button>
            {hasActiveFilters ? (
              <Link
                href="/alerts"
                className="rounded-lg border border-soc-line px-3.5 py-2 text-xs text-soc-muted transition hover:text-soc-text"
              >
                Clear
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      {detailId && !detail ? (
        <section className="soc-panel mt-5 border-soc-amber/20 p-4" role="alert">
          <p className="text-xs text-soc-amber">
            The requested alert could not be loaded. It may not exist in the stored
            alert set.
          </p>
        </section>
      ) : null}
      {detail ? (
        <AlertDetailPanel
          detail={detail}
          closeHref={hrefWith(params, { alert: undefined })}
        />
      ) : null}

      <section className="soc-panel mt-5 overflow-hidden" aria-labelledby="alerts-table-title">
        <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
          <BellRing className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="alerts-table-title" className="text-sm font-semibold text-soc-text">
            Stored alerts
          </h3>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            {alerts.total} total · page {alerts.page} of {Math.max(alerts.pages, 1)}
          </span>
        </div>

        {alerts.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-soc-muted">
            {hasActiveFilters
              ? "No stored alerts match the current filters."
              : "No alerts have been ingested yet. Use “Ingest alerts” to fetch recent alerts from Wazuh."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-black/20 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Timestamp</th>
                  <th scope="col" className="px-4 py-3 font-medium">Severity</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rule ID</th>
                  <th scope="col" className="px-4 py-3 font-medium">Description</th>
                  <th scope="col" className="px-4 py-3 font-medium">Source IP</th>
                  <th scope="col" className="px-4 py-3 font-medium">Destination IP</th>
                  <th scope="col" className="px-4 py-3 font-medium">Agent</th>
                  <th scope="col" className="px-4 py-3 font-medium">Protocol</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-soc-line/70">
                {alerts.items.map((alert) => (
                  <tr key={alert.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-faint">
                      {formatTimestamp(alert.alert_timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${severityStyles[alert.severity]}`}
                      >
                        {alert.severity}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                      {alert.rule_id}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={hrefWith(params, { alert: alert.id })}
                        className="max-w-md text-xs font-medium text-soc-text hover:text-soc-accent"
                      >
                        {alert.rule_description}
                      </Link>
                      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-faint">
                        level {alert.rule_level}
                        {alert.source_type ? ` · ${alert.source_type}` : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                      {endpoint(alert.source_ip, alert.source_port)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                      {endpoint(alert.destination_ip, alert.destination_port)}
                    </td>
                    <td className="px-4 py-3 text-xs text-soc-muted">
                      {alert.agent_name ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] uppercase text-soc-muted">
                      {alert.protocol ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-soc-line-strong bg-black/20 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-muted">
                        {alert.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-soc-line px-4 py-3 text-xs text-soc-muted">
          <span>
            Showing {alerts.items.length} of {alerts.total}
          </span>
          <div className="flex gap-2">
            {alerts.page > 1 ? (
              <Link
                href={hrefWith(params, { page: String(alerts.page - 1) })}
                className="rounded-lg border border-soc-line px-3 py-1.5 hover:text-soc-text"
              >
                Previous
              </Link>
            ) : (
              <span className="rounded-lg border border-soc-line/50 px-3 py-1.5 opacity-50">
                Previous
              </span>
            )}
            {alerts.page < alerts.pages ? (
              <Link
                href={hrefWith(params, { page: String(alerts.page + 1) })}
                className="rounded-lg border border-soc-line px-3 py-1.5 hover:text-soc-text"
              >
                Next
              </Link>
            ) : (
              <span className="rounded-lg border border-soc-line/50 px-3 py-1.5 opacity-50">
                Next
              </span>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function AlertsSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="h-16 rounded-xl border border-soc-line bg-soc-panel/60" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-28 rounded-xl border border-soc-line bg-soc-panel/60"
          />
        ))}
      </div>
      <div className="h-80 rounded-xl border border-soc-line bg-soc-panel/60" />
    </div>
  );
}

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("alerts:read");
  const canIngest = user.permissions.includes("wazuh:sync");
  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="SOC alerts"
        description="Normalized alerts stored in PostgreSQL and read through FastAPI. Wazuh credentials never reach the browser."
        badge="Phase 5 · Ingestion pipeline"
        action={<AlertIngestButton canIngest={canIngest} />}
      />

      <Suspense fallback={<AlertsSkeleton />}>
        <AlertsDashboard params={params} />
      </Suspense>

      <p className="mt-4 text-[11px] leading-5 text-soc-faint">
        Manual and scheduled ingestion insert only new alerts; existing records and
        triage state are never overwritten. Background ingestion is opt-in and
        limited to a single API process.
      </p>
    </>
  );
}
