import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  BellRing,
  CircleDashed,
  FileBarChart2,
  Flame,
  ShieldAlert,
  Zap,
} from "lucide-react";

import {
  AlertsTrendChart,
  CategoryBarChart,
  IncidentStatusDonut,
  ResponseActivityChart,
} from "@/components/charts";
import { ChartCard } from "@/components/chart-card";
import { PageHeader } from "@/components/page-header";
import { ReportExportActions } from "@/components/report-export";
import { StatCard } from "@/components/stat-card";
import { ErrorState, TableSkeleton } from "@/components/state-panels";
import { requirePermission } from "@/lib/auth";
import { getDashboardOverview } from "@/services/dashboard";
import { getIncidentStatistics } from "@/services/incidents";
import type { DashboardOverview } from "@/types";

export const metadata: Metadata = {
  title: "Reports",
};

type SearchParams = Record<string, string | string[] | undefined>;

const RANGES = [
  { hours: 24, label: "Last 24 hours" },
  { hours: 168, label: "Last 7 days" },
  { hours: 720, label: "Last 30 days" },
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

async function ReportsDashboard({
  rangeHours,
  overview,
}: {
  rangeHours: number;
  overview: DashboardOverview;
}) {
  const end = new Date();
  const start = new Date(end.getTime() - rangeHours * 3_600_000);
  const incidents = await getIncidentStatistics(start.toISOString(), end.toISOString());

  if (!overview) {
    return (
      <ErrorState
        title="Report data is unavailable"
        message="The control-plane API could not be reached. Reports are generated only from real PostgreSQL data via FastAPI."
      />
    );
  }

  const responseDenominator = overview.responses_succeeded + overview.responses_failed;
  const successRate =
    responseDenominator > 0
      ? `${Math.round((overview.responses_succeeded / responseDenominator) * 100)}%`
      : "—";

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total alerts" value={String(overview.alerts_total)} note={`Previous period: ${overview.alerts_previous_total}`} icon={BellRing} gradient="from-blue-500 to-violet-500" />
        <StatCard label="Incidents (range)" value={String(incidents?.created_in_range ?? 0)} note={`${overview.incidents_total} total · ${overview.incidents_active} active`} icon={ShieldAlert} gradient="from-cyan-500 to-blue-500" />
        <StatCard label="Active blocked IPs" value={String(overview.blocked_ips_active)} note="Project-managed UFW blocks" icon={Flame} gradient="from-orange-500 to-amber-400" />
        <StatCard label="Response success rate" value={successRate} note={`Succeeded ${overview.responses_succeeded} · Failed ${overview.responses_failed}`} icon={Zap} gradient="from-emerald-500 to-teal-300" />
        <StatCard label="Failed responses" value={String(overview.responses_failed)} note={`Simulated ${overview.responses_simulated} · Pending approvals ${overview.pending_approvals}`} icon={CircleDashed} gradient="from-red-500 to-rose-400" />
        <StatCard label="Critical alerts" value={String(overview.severity_counts.critical ?? 0)} note={`High ${overview.severity_counts.high ?? 0} · Medium ${overview.severity_counts.medium ?? 0} · Low ${overview.severity_counts.low ?? 0}`} icon={ShieldAlert} gradient="from-red-500 to-orange-400" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,0.9fr)]">
        <ChartCard title="Alert trends" subtitle="Alerts per bucket in selected range">
          <AlertsTrendChart data={overview.timeseries} />
        </ChartCard>
        <ChartCard title="Attack categories" subtitle="Classified from stored alert fields">
          <CategoryBarChart data={overview.categories} />
        </ChartCard>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <ChartCard title="Incident status" subtitle="All incidents by lifecycle status">
          <IncidentStatusDonut counts={overview.incident_status_counts} />
        </ChartCard>
        <ChartCard title="Automated response activity" subtitle="Block/unblock executions in range">
          <ResponseActivityChart data={overview.response_activity} />
        </ChartCard>
      </div>

      <section className="soc-panel mt-5 p-4" aria-labelledby="report-notes-title">
        <h3 id="report-notes-title" className="text-sm font-semibold text-soc-text">Report notes</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-soc-muted">
          <li>Generated {formatTimestamp(overview.generated_at)} UTC from live PostgreSQL aggregates.</li>
          <li>CSV export contains the summary, severity/incident/category breakdowns and the full time series for the selected range.</li>
          <li>PDF export is available via Print (browser PDF) — the backend has no PDF generator.</li>
          <li>Simulated (dry-run) responses are counted separately and never as successes.</li>
        </ul>
      </section>
    </>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("reports:read");
  const params = await searchParams;
  const rawRange = typeof params.range === "string" ? Number.parseInt(params.range, 10) : 24;
  const rangeHours = [24, 168, 720].includes(rawRange) ? rawRange : 24;

  // Export needs the same overview payload; fetch once here for the header action.
  const overview = await getDashboardOverview(rangeHours);

  return (
    <>
      <PageHeader
        eyebrow="Governance"
        title="Reports"
        description="Operational reporting from real stored data: alerts, incidents, firewall blocks and automated responses."
        badge="Phase 10 · Reporting"
        action={overview ? <ReportExportActions overview={overview} /> : undefined}
      />
      <div className="mb-5 flex flex-wrap gap-2" aria-label="Report time range">
        {RANGES.map((range) => (
          <Link
            key={range.hours}
            href={`/reports?range=${range.hours}`}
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
        <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-soc-faint">
          <FileBarChart2 className="size-3.5" aria-hidden="true" />
          CSV from live data · PDF via print
        </span>
      </div>
      {overview ? (
        <Suspense fallback={<TableSkeleton rows={8} />}>
          <ReportsDashboard rangeHours={rangeHours} overview={overview} />
        </Suspense>
      ) : (
        <ErrorState
          title="Report data is unavailable"
          message="The control-plane API could not be reached. Reports are generated only from real PostgreSQL data via FastAPI."
        />
      )}
    </>
  );
}
