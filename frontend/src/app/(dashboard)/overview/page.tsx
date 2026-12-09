import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Activity,
  ArrowRight,
  BellRing,
  CircleCheck,
  CircleDashed,
  Database,
  Flame,
  Network,
  Radar,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
} from "lucide-react";

import {
  BackendHealthPanel,
  BackendHealthSkeleton,
} from "@/components/backend-health-panel";
import { MetricCard } from "@/components/metric-card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Overview",
};

const readiness = [
  {
    label: "Windows control plane",
    detail: "Next.js + FastAPI",
    state: "Ready",
    tone: "ready",
  },
  {
    label: "PostgreSQL 18",
    detail: "SQLAlchemy 2.x configuration",
    state: "Configured",
    tone: "ready",
  },
  {
    label: "Wazuh Manager / Indexer",
    detail: "Backend-mediated monitoring APIs",
    state: "Phase 4",
    tone: "ready",
  },
  {
    label: "Suricata + Nginx telemetry",
    detail: "Already forwarding to Wazuh",
    state: "Monitoring",
    tone: "pending",
  },
  {
    label: "Restricted firewall helper",
    detail: "Allow-listed SSH operations",
    state: "Planned",
    tone: "pending",
  },
  {
    label: "Automated response engine",
    detail: "Policy-driven containment",
    state: "Planned",
    tone: "pending",
  },
] as const;

const quickLinks = [
  {
    href: "/alerts",
    label: "Alert queue",
    description: "Prepared for Wazuh ingestion",
    icon: BellRing,
  },
  {
    href: "/incidents",
    label: "Incident workspace",
    description: "Triage and response lifecycle",
    icon: ShieldAlert,
  },
  {
    href: "/firewall",
    label: "Firewall control",
    description: "Restricted Ubuntu integration",
    icon: Flame,
  },
] as const;

export default function OverviewPage() {
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Security operations overview"
        description="Control-plane readiness for the Automated Incident Response System. Wazuh monitoring is available through FastAPI when backend credentials are configured."
        badge="Phase 4 · Wazuh monitoring"
        action={
          <Link
            href="/system-health"
            className="inline-flex items-center gap-2 rounded-lg border border-soc-accent/25 bg-soc-accent/[0.07] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:border-soc-accent/40 hover:bg-soc-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
          >
            Open system health
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-soc-accent/15 bg-soc-accent/[0.045] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Sparkles
            className="mt-0.5 size-4 shrink-0 text-soc-accent"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-medium text-soc-text">
              Phase 4 adds read-only Wazuh monitoring and alert synchronization.
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-soc-muted">
              Authentication and RBAC protect every Wazuh endpoint. Firewall
              actions and automated response remain intentionally disabled.
            </p>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.13em] text-soc-accent/80">
          Read-only integration
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Active alerts"
          value="0"
          note="No alert ingestion configured"
          icon={BellRing}
          tone="cyan"
        />
        <MetricCard
          label="Open incidents"
          value="0"
          note="Incident workflow starts in Phase 2"
          icon={ShieldAlert}
          tone="red"
        />
        <MetricCard
          label="Firewall actions"
          value="0"
          note="Command execution is not enabled"
          icon={Flame}
          tone="amber"
        />
        <MetricCard
          label="Monitored agents"
          value="—"
          note="Wazuh agent API not connected"
          icon={Radar}
          tone="green"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <Suspense fallback={<BackendHealthSkeleton />}>
          <BackendHealthPanel />
        </Suspense>

        <section className="soc-panel p-5 sm:p-6" aria-labelledby="readiness-title">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="soc-kicker">Architecture</p>
              <h3
                id="readiness-title"
                className="mt-1.5 text-base font-semibold text-soc-text"
              >
                Platform readiness
              </h3>
            </div>
            <span className="rounded-full border border-soc-line bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-faint">
              Roadmap
            </span>
          </div>

          <ul className="mt-4 divide-y divide-soc-line/70">
            {readiness.map((item) => (
              <li
                key={item.label}
                className="flex items-center justify-between gap-4 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.tone === "ready" ? (
                    <CircleCheck
                      className="size-4 shrink-0 text-soc-green"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  ) : (
                    <CircleDashed
                      className="size-4 shrink-0 text-soc-faint"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-soc-text">
                      {item.label}
                    </p>
                    <p className="truncate text-[10px] text-soc-faint">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] ${
                    item.tone === "ready" ? "text-soc-green" : "text-soc-faint"
                  }`}
                >
                  {item.state}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,0.55fr)]">
        <section className="soc-panel overflow-hidden" aria-labelledby="activity-title">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-soc-line/70 px-5 py-4 sm:px-6">
            <div>
              <p className="soc-kicker">Operations</p>
              <h3
                id="activity-title"
                className="mt-1.5 text-base font-semibold text-soc-text"
              >
                Recent activity
              </h3>
            </div>
            <Link
              href="/audit-logs"
              className="inline-flex items-center gap-1.5 text-[11px] text-soc-muted transition hover:text-soc-accent"
            >
              Audit trail
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead>
                <tr className="border-b border-soc-line/60 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                  <th className="px-5 py-3 font-medium sm:px-6">Time</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Signal</th>
                  <th className="px-5 py-3 text-right font-medium sm:px-6">
                    Severity
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={4} className="px-5 py-14 text-center sm:px-6">
                    <ShieldCheck
                      className="mx-auto size-7 text-soc-faint/60"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-xs font-medium text-soc-muted">
                      No alerts or incidents recorded
                    </p>
                    <p className="mx-auto mt-1 max-w-sm text-[11px] leading-5 text-soc-faint">
                      Wazuh and Suricata events will appear here after the
                      integration service is implemented and secured.
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-3">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="soc-panel group flex items-center gap-3.5 p-4 transition hover:border-soc-line-strong hover:bg-soc-raised/70"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-line bg-black/20 text-soc-muted transition group-hover:border-soc-accent/25 group-hover:text-soc-accent">
                  <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-soc-text">
                    {item.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-soc-faint">
                    {item.description}
                  </span>
                </span>
                <ArrowRight
                  className="size-3.5 text-soc-faint transition group-hover:translate-x-0.5 group-hover:text-soc-accent"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </div>

      <section className="soc-panel mt-5 p-5 sm:p-6" aria-labelledby="pipeline-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="soc-kicker">Data path</p>
            <h3
              id="pipeline-title"
              className="mt-1.5 text-base font-semibold text-soc-text"
            >
              Control-plane boundary
            </h3>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            Credentials remain server-side
          </span>
        </div>

        <div className="mt-5 grid gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-center">
          <PipelineNode
            icon={Network}
            title="Kali / monitored hosts"
            subtitle="Simulation and network traffic"
          />
          <PipelineArrow />
          <PipelineNode
            icon={Server}
            title="Ubuntu security stack"
            subtitle="Wazuh · Suricata · Nginx · UFW"
          />
          <PipelineArrow />
          <PipelineNode
            icon={TerminalSquare}
            title="FastAPI control plane"
            subtitle="REST API · validation · orchestration"
            active
          />
          <PipelineArrow />
          <PipelineNode
            icon={Database}
            title="Next.js + PostgreSQL"
            subtitle="SOC console and platform data"
          />
        </div>
      </section>
    </>
  );
}

interface PipelineNodeProps {
  icon: typeof Activity;
  title: string;
  subtitle: string;
  active?: boolean;
}

function PipelineNode({
  icon: Icon,
  title,
  subtitle,
  active = false,
}: PipelineNodeProps) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        active
          ? "border-soc-accent/25 bg-soc-accent/[0.055]"
          : "border-soc-line/80 bg-black/15"
      }`}
    >
      <Icon
        className={`size-4 ${active ? "text-soc-accent" : "text-soc-faint"}`}
        strokeWidth={1.8}
        aria-hidden="true"
      />
      <p className="mt-2.5 text-[11px] font-medium text-soc-text">{title}</p>
      <p className="mt-0.5 text-[10px] leading-4 text-soc-faint">{subtitle}</p>
    </div>
  );
}

function PipelineArrow() {
  return (
    <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
      <ArrowRight className="size-3.5 text-soc-faint/60" />
    </div>
  );
}
