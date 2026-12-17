import Link from "next/link";
import {
  AppWindow,
  Database,
  Flame,
  Radar,
  Server,
  Radio,
} from "lucide-react";

import { formatTimestamp } from "@/lib/format";
import type { LiveSnapshot } from "@/services/network";
import type { FirewallHealth, HealthResponse, WazuhHealthResponse } from "@/types";

export type InfrastructureState = "online" | "warning" | "offline" | "unknown";

export interface InfrastructureService {
  key: string;
  name: string;
  status: string;
  state: InfrastructureState;
  lastSuccess: string | null;
  detail: string;
  href: string;
  icon: typeof Server;
}

const STATE_STYLES: Record<InfrastructureState, string> = {
  online: "border-green-400/30 bg-green-500/10 text-green-600",
  warning: "border-amber-400/30 bg-amber-500/10 text-amber-600",
  offline: "border-red-400/30 bg-red-500/10 text-red-600",
  unknown: "border-slate-400/30 bg-slate-500/10 text-slate-500",
};

const STATE_DOT: Record<InfrastructureState, string> = {
  online: "bg-green-500 status-pulse",
  warning: "bg-amber-500",
  offline: "bg-red-500",
  unknown: "bg-slate-400",
};

export function buildInfrastructureServices({
  health,
  wazuh,
  firewall,
  live,
  websocketState,
}: {
  health: HealthResponse | null;
  wazuh: WazuhHealthResponse | null;
  firewall: FirewallHealth | null;
  live: LiveSnapshot | null;
  websocketState: "connecting" | "live" | "offline";
}): InfrastructureService[] {
  const database = health?.components.database;
  const databaseOk = database?.status === "ok";
  const managerOk = wazuh?.manager.reachable === true && wazuh.manager.configured;
  const indexerOk =
    wazuh?.indexer.reachable === true &&
    wazuh.indexer.configured &&
    !wazuh.indexer.error_category;
  const wazuhState: InfrastructureState = !wazuh
    ? "unknown"
    : wazuh.status === "not_configured"
      ? "unknown"
      : managerOk && indexerOk
        ? "online"
        : "offline";
  const suricataLast = live?.last_events?.suricata ?? null;
  const nginxLast = live?.last_events?.nginx ?? null;
  const ufwState: InfrastructureState = !firewall
    ? "unknown"
    : !firewall.enabled
      ? "unknown"
      : !firewall.configured
        ? "unknown"
        : firewall.reachable && firewall.ufw_active
          ? "online"
          : firewall.reachable
            ? "warning"
            : "offline";

  return [
    {
      key: "wazuh",
      name: "Wazuh",
      status: !wazuh ? "Unknown" : wazuh.status === "not_configured" ? "Not Configured" : wazuhState === "online" ? "Online" : "Offline",
      state: wazuhState,
      lastSuccess: wazuh?.timestamp ?? null,
      detail: wazuh?.manager.version ? `Manager v${wazuh.manager.version}` : (wazuh?.manager.detail ?? "Health probe unavailable"),
      href: "/wazuh",
      icon: Radar,
    },
    {
      key: "suricata",
      name: "Suricata",
      status: suricataLast ? "Online" : "No Data",
      state: suricataLast ? "online" : "unknown",
      lastSuccess: suricataLast,
      detail: suricataLast ? "Latest stored event received" : "No stored Suricata event yet",
      href: "/network",
      icon: Radar,
    },
    {
      key: "nginx",
      name: "Nginx",
      status: nginxLast ? "Online" : "No Data",
      state: nginxLast ? "online" : "unknown",
      lastSuccess: nginxLast,
      detail: nginxLast ? "Latest stored web event received" : "No stored Nginx event yet",
      href: "/web-security",
      icon: AppWindow,
    },
    {
      key: "ufw",
      name: "UFW",
      status: !firewall
        ? "Unknown"
        : !firewall.enabled
          ? "Disabled"
          : !firewall.configured
            ? "Not Configured"
            : firewall.reachable && firewall.ufw_active
              ? "Online"
              : firewall.reachable
                ? "Warning"
                : "Offline",
      state: ufwState,
      lastSuccess: firewall?.checked_at ?? null,
      detail: firewall?.detail ?? "Firewall health probe unavailable",
      href: "/firewall",
      icon: Flame,
    },
    {
      key: "fastapi",
      name: "FastAPI",
      status: health ? (health.status === "ok" ? "Online" : "Warning") : "Offline",
      state: !health ? "offline" : health.status === "ok" ? "online" : "warning",
      lastSuccess: health?.timestamp ?? null,
      detail: health ? `${health.service} v${health.version}` : "Health endpoint unreachable",
      href: "/system-health",
      icon: Server,
    },
    {
      key: "postgresql",
      name: "PostgreSQL",
      status: !health ? "Unknown" : databaseOk ? "Online" : "Offline",
      state: !health ? "unknown" : databaseOk ? "online" : "offline",
      lastSuccess: health?.timestamp ?? null,
      detail: databaseOk
        ? `${database?.latency_ms?.toFixed(1) ?? "—"} ms probe`
        : "Database probe unavailable",
      href: "/system-health",
      icon: Database,
    },
    {
      key: "websocket",
      name: "WebSocket",
      status: websocketState === "live" ? "Online" : websocketState === "connecting" ? "Connecting" : "Offline",
      state: websocketState === "live" ? "online" : websocketState === "connecting" ? "warning" : "offline",
      lastSuccess: websocketState === "live" ? new Date().toISOString() : null,
      detail: "Shared realtime security-event stream",
      href: "/system-health",
      icon: Radio,
    },
  ];
}

export function InfrastructureStatus({ services }: { services: InfrastructureService[] }) {
  return (
    <section className="soc-panel overflow-hidden" aria-labelledby="infrastructure-status-title">
      <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
        <Server className="size-4 text-soc-accent" aria-hidden="true" />
        <h3 id="infrastructure-status-title" className="text-sm font-semibold text-soc-text">
          Infrastructure Status
        </h3>
        <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
          Actual health checks
        </span>
      </div>
      <ul className="grid divide-y divide-soc-line/70 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {services.map((service) => {
          const Icon = service.icon;
          return (
            <li key={service.key}>
              <Link
                href={service.href}
                className="flex items-start gap-3 px-4 py-3 transition hover:bg-soc-raised/60"
                title={`${service.name}: ${service.detail}`}
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-soc-line bg-soc-raised text-soc-muted">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-soc-text">{service.name}</span>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] ${STATE_STYLES[service.state]}`}>
                      <span className={`size-1.5 rounded-full ${STATE_DOT[service.state]}`} aria-hidden="true" />
                      {service.status}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-[11px] text-soc-faint" title={service.detail}>
                    {service.detail}
                  </span>
                  <span className="mt-0.5 block font-mono text-[9px] text-soc-faint">
                    {service.lastSuccess ? `Last success ${formatTimestamp(service.lastSuccess)}` : "No successful check recorded"}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
