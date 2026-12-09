import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Activity,
  ArrowUpRight,
  Cable,
  Database,
  KeyRound,
  Network,
  Server,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";

import {
  BackendHealthPanel,
  BackendHealthSkeleton,
} from "@/components/backend-health-panel";
import { PageHeader } from "@/components/page-header";
import { getApiBaseUrl } from "@/lib/api";

export const metadata: Metadata = {
  title: "System Health",
};

const integrationStates = [
  {
    name: "Wazuh Manager API",
    detail: "Port 55000 · status, agents and manager info",
    phase: "Phase 4",
    icon: Server,
  },
  {
    name: "Wazuh Indexer API",
    detail: "Port 9200 · alert search and synchronization",
    phase: "Phase 4",
    icon: Database,
  },
  {
    name: "Restricted SSH firewall helper",
    detail: "Ubuntu Server · allow-listed UFW operations",
    phase: "Planned",
    icon: TerminalSquare,
  },
] as const;

export default function SystemHealthPage() {
  const apiBaseUrl = getApiBaseUrl();

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="System health"
        description="Control-plane liveness, database connectivity and integration readiness. Wazuh connectivity is probed by FastAPI and reported on the Wazuh page."
        badge="Live health probe"
      />

      <Suspense fallback={<BackendHealthSkeleton />}>
        <BackendHealthPanel />
      </Suspense>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="soc-panel p-5 sm:p-6" aria-labelledby="integrations-title">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="soc-kicker">External systems</p>
              <h3
                id="integrations-title"
                className="mt-1.5 text-base font-semibold text-soc-text"
              >
                Integration readiness
              </h3>
            </div>
            <span className="rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-accent">
              Backend-probed
            </span>
          </div>

          <ul className="mt-4 space-y-2.5">
            {integrationStates.map((integration) => {
              const Icon = integration.icon;
              return (
                <li
                  key={integration.name}
                  className="flex items-center gap-3 rounded-xl border border-soc-line/80 bg-black/15 p-3.5"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-line bg-soc-panel text-soc-faint">
                    <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-soc-text">
                      {integration.name}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-soc-faint">
                      {integration.detail}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-faint">
                    {integration.phase}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-4 border-t border-soc-line/70 pt-3.5 text-[11px] leading-5 text-soc-faint">
            Readiness reflects implementation state. Wazuh reachability is checked live
            by FastAPI on the Wazuh page; other integrations are added with their phase.
          </p>
        </section>

        <section className="soc-panel p-5 sm:p-6" aria-labelledby="endpoints-title">
          <p className="soc-kicker">API surface</p>
          <h3
            id="endpoints-title"
            className="mt-1.5 text-base font-semibold text-soc-text"
          >
            Control-plane endpoints
          </h3>

          <dl className="mt-4 space-y-3">
            <div className="rounded-lg border border-soc-line/80 bg-black/15 p-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                Health
              </dt>
              <dd className="mt-1.5 flex items-center gap-2 font-mono text-[11px] text-soc-text">
                <span className="rounded border border-soc-green/20 bg-soc-green/10 px-1.5 py-0.5 text-[9px] text-soc-green">
                  GET
                </span>
                /api/system/health
              </dd>
            </div>
            <div className="rounded-lg border border-soc-line/80 bg-black/15 p-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                Swagger UI
              </dt>
              <dd className="mt-1.5 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-soc-text">/docs</span>
                <a
                  href={`${apiBaseUrl}/docs`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-soc-accent transition hover:text-soc-accent/80"
                >
                  Open
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </a>
              </dd>
            </div>
            <div className="rounded-lg border border-soc-line/80 bg-black/15 p-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                API base
              </dt>
              <dd className="mt-1.5 truncate font-mono text-[11px] text-soc-muted">
                {apiBaseUrl}/api
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-soc-accent/15 bg-soc-accent/[0.04] p-3">
            <Cable
              className="mt-0.5 size-3.5 shrink-0 text-soc-accent"
              aria-hidden="true"
            />
            <p className="text-[10px] leading-5 text-soc-muted">
              The Next.js server reads the health endpoint. Wazuh, SSH and
              database credentials stay in FastAPI environment variables.
            </p>
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <section className="soc-panel p-5">
          <span className="flex size-9 items-center justify-center rounded-lg border border-soc-green/20 bg-soc-green/10 text-soc-green">
            <Activity className="size-4" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-sm font-semibold text-soc-text">
            Centralized logging
          </h3>
          <p className="mt-2 text-[11px] leading-5 text-soc-muted">
            Structured application, request and error logs include correlation
            IDs. Secrets are excluded from log output.
          </p>
        </section>

        <section className="soc-panel p-5">
          <span className="flex size-9 items-center justify-center rounded-lg border border-soc-accent/20 bg-soc-accent/10 text-soc-accent">
            <KeyRound className="size-4" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-sm font-semibold text-soc-text">
            Secret isolation
          </h3>
          <p className="mt-2 text-[11px] leading-5 text-soc-muted">
            Backend settings use secret-aware types. Only allowed CORS origins
            can call the API, and no infrastructure credentials are bundled into
            the frontend.
          </p>
        </section>

        <section className="soc-panel p-5">
          <span className="flex size-9 items-center justify-center rounded-lg border border-soc-violet/20 bg-soc-violet/10 text-soc-violet">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-sm font-semibold text-soc-text">
            Controlled scope
          </h3>
          <p className="mt-2 text-[11px] leading-5 text-soc-muted">
            No firewall command execution, authentication bypass, or automated
            response is present. Those features require separate design and
            approval.
          </p>
        </section>
      </div>

      <section className="soc-panel mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-line bg-black/20 text-soc-muted">
            <Network className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-medium text-soc-text">
              PostgreSQL setup pending
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-soc-muted">
              A local PostgreSQL 18 instance is running. Create the
              least-privilege `automated_incident_response` database, set
              `DATABASE_URL` in the backend `.env`, then run
              `alembic upgrade head`.
            </p>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-amber">
          Manual step
        </span>
      </section>
    </>
  );
}
