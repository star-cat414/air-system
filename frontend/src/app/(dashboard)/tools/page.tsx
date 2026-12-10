import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  AppWindow,
  ArrowRight,
  Blocks,
  Flame,
  Radar,
  type LucideIcon,
} from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { ErrorState, TableSkeleton } from "@/components/state-panels";
import { requirePermission } from "@/lib/auth";
import { isoHoursAgo } from "@/lib/time-range";
import { listStoredAlerts } from "@/services/alerts";
import { getFirewallHealth, getFirewallStatus } from "@/services/firewall";
import { getWazuhHealth, listWazuhAgents } from "@/services/wazuh";

export const metadata: Metadata = {
  title: "Security Tools",
};

type Tone = "green" | "amber" | "red" | "slate";

const pillStyles: Record<Tone, string> = {
  green: "border-soc-green/30 bg-soc-green/10 text-soc-green",
  amber: "border-soc-amber/30 bg-soc-amber/10 text-soc-amber",
  red: "border-soc-red/30 bg-soc-red/10 text-soc-red",
  slate: "border-soc-line bg-soc-raised text-soc-muted",
};

const tileStyles: Record<string, string> = {
  blue: "border-soc-accent/20 bg-soc-accent/10 text-soc-accent",
  violet: "border-soc-violet/20 bg-soc-violet/10 text-soc-violet",
  amber: "border-soc-amber/20 bg-soc-amber/10 text-soc-amber",
  red: "border-soc-red/20 bg-soc-red/10 text-soc-red",
};

interface ToolCardData {
  name: string;
  icon: LucideIcon;
  tile: string;
  status: string;
  tone: Tone;
  href: string;
  detail: string;
  rows: Array<[string, string]>;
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

async function ToolsDashboard() {
  const start24h = isoHoursAgo(24);
  const [wazuhHealth, agents, firewallHealth, firewallStatus, suricataDay, nginxDay, suricataLatest, nginxLatest] =
    await Promise.all([
      getWazuhHealth(),
      listWazuhAgents(100),
      getFirewallHealth(),
      getFirewallStatus(),
      listStoredAlerts({ source_type: "suricata", start_time: start24h, page: 1, page_size: 1 }),
      listStoredAlerts({ source_type: "nginx", start_time: start24h, page: 1, page_size: 1 }),
      listStoredAlerts({ source_type: "suricata", page: 1, page_size: 1, sort_by: "alert_timestamp", sort_order: "desc" }),
      listStoredAlerts({ source_type: "nginx", page: 1, page_size: 1, sort_by: "alert_timestamp", sort_order: "desc" }),
    ]);

  if (!wazuhHealth && !firewallHealth && !suricataDay && !nginxDay) {
    return (
      <ErrorState
        title="Security tool status is unavailable"
        message="The control-plane API could not be reached, so no integration could be probed. Statuses on this page are probed by FastAPI at request time — nothing is fabricated."
      />
    );
  }

  const wazuhConnected =
    wazuhHealth?.manager.reachable === true &&
    wazuhHealth.indexer.reachable === true &&
    !wazuhHealth.indexer.error_category;
  const wazuhCards: ToolCardData = {
    name: "Wazuh",
    icon: Radar,
    tile: "blue",
    status: !wazuhHealth
      ? "Unavailable"
      : wazuhHealth.status === "not_configured"
        ? "Not Connected"
        : wazuhConnected
          ? "Connected"
          : "Offline",
    tone: !wazuhHealth
      ? "slate"
      : wazuhHealth.status === "not_configured"
        ? "amber"
        : wazuhConnected
          ? "green"
          : "red",
    href: "/wazuh",
    detail: wazuhHealth?.manager.version
      ? `Manager v${wazuhHealth.manager.version} · Indexer ${wazuhHealth.alerts_index}`
      : (wazuhHealth?.manager.detail ?? "Manager/Indexer probe unavailable"),
    rows: [
      ["Agents registered", agents ? String(agents.total) : "—"],
      ["Last sync", formatTimestamp(wazuhHealth?.last_sync_at)],
      ["Indexer index", wazuhHealth?.alerts_index ?? "—"],
    ],
  };

  const suricataLatestItem = suricataLatest?.items[0];
  const nginxLatestItem = nginxLatest?.items[0];

  const suricataCard: ToolCardData = {
    name: "Suricata IDS",
    icon: Blocks,
    tile: "violet",
    status: suricataLatestItem ? "Telemetry flowing" : "Not Connected",
    tone: suricataLatestItem ? "green" : "amber",
    href: "/network",
    detail:
      "No direct Suricata probe exists in this architecture — status is derived honestly from stored Wazuh telemetry (eve.json via the agent).",
    rows: [
      ["Events (24h)", suricataDay ? String(suricataDay.total) : "—"],
      ["Events detected (stored)", suricataLatest ? String(suricataLatest.total) : "—"],
      ["Last event received", formatTimestamp(suricataLatestItem?.alert_timestamp)],
    ],
  };

  const nginxCard: ToolCardData = {
    name: "Nginx",
    icon: AppWindow,
    tile: "amber",
    status: nginxLatestItem ? "Telemetry flowing" : "Not Connected",
    tone: nginxLatestItem ? "green" : "amber",
    href: "/web-security",
    detail:
      "No direct Nginx probe exists in this architecture — access/error log status is derived from stored Wazuh alerts classified as nginx.",
    rows: [
      ["Web events (24h)", nginxDay ? String(nginxDay.total) : "—"],
      ["Events detected (stored)", nginxLatest ? String(nginxLatest.total) : "—"],
      ["Last event received", formatTimestamp(nginxLatestItem?.alert_timestamp)],
    ],
  };

  const ufwCard: ToolCardData = {
    name: "UFW Firewall",
    icon: Flame,
    tile: "red",
    status: !firewallHealth
      ? "Unavailable"
      : !firewallHealth.enabled
        ? "Disabled in backend"
        : !firewallHealth.configured
          ? "Not configured"
          : firewallHealth.reachable
            ? firewallHealth.ufw_active
              ? "Active"
              : "Helper reachable, UFW inactive"
            : "Unreachable",
    tone: !firewallHealth || !firewallHealth.enabled || !firewallHealth.configured
      ? "amber"
      : firewallHealth.reachable
        ? "green"
        : "red",
    href: "/firewall",
    detail: firewallHealth?.detail ?? "Firewall health unavailable (probed via restricted helper over SSH)",
    rows: [
      ["UFW rules", firewallStatus ? String(firewallStatus.total) : "—"],
      ["Backend dry-run", firewallHealth ? (firewallHealth.dry_run ? "On" : "Off") : "—"],
      ["Helper dry-run", firewallHealth?.helper_dry_run == null ? "Unknown" : firewallHealth.helper_dry_run ? "On" : "Off"],
      ["Last checked", formatTimestamp(firewallHealth?.checked_at)],
    ],
  };

  const cards: ToolCardData[] = [wazuhCards, suricataCard, nginxCard, ufwCard];

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.name} className="soc-panel soc-card-hover p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-11 items-center justify-center rounded-xl border ${tileStyles[card.tile]}`}
                  >
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-soc-text">{card.name}</h3>
                    <p className="mt-0.5 text-[11px] text-soc-faint">{card.detail}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${pillStyles[card.tone]}`}
                >
                  <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                  {card.status}
                </span>
              </div>
              <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                {card.rows.map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-soc-line/80 bg-soc-raised/60 px-3 py-2">
                    <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">{label}</dt>
                    <dd className="mt-0.5 truncate text-xs font-medium text-soc-text" title={value}>{value}</dd>
                  </div>
                ))}
              </dl>
              <Link
                href={card.href}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-soc-accent transition hover:text-soc-text"
              >
                View details <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </article>
          );
        })}
      </div>
      <p className="mt-4 text-[11px] leading-5 text-soc-faint">
        Wazuh and UFW are probed live by FastAPI (Manager/Indexer APIs through the SSH tunnel; UFW via the restricted
        helper over key-verified SSH). Suricata and Nginx have no direct probe endpoint in this architecture, so their
        status is derived from stored telemetry timestamps — a tool with no stored events honestly shows
        “Not Connected”.
      </p>
    </>
  );
}

export default async function ToolsPage() {
  await requirePermission("wazuh:read");

  return (
    <>
      <PageHeader
        eyebrow="Integrations"
        title="Security Tools"
        description="Live connection and health status for Wazuh, Suricata, Nginx and UFW — probed by the FastAPI backend at request time."
        badge="Backend-probed"
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <ToolsDashboard />
      </Suspense>
    </>
  );
}
