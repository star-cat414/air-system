import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CircleDashed, ClipboardList, Radar, ShieldAlert } from "lucide-react";

import { MetricCard } from "@/components/metric-card";
import { PageHeader } from "@/components/page-header";
import {
  DecisionActions,
  EvaluateAlertForm,
  PolicyForm,
  PolicyStatusButtons,
} from "@/components/policy-panels";
import { requirePermission } from "@/lib/auth";
import {
  listEvaluations,
  listPolicies,
  type PolicyQuery,
} from "@/services/policies";
import type { PolicyDecision } from "@/types";

export const metadata: Metadata = {
  title: "Policies",
};

type SearchParams = Record<string, string | string[] | undefined>;
const PAGE_SIZE = 20;

const decisionStyles: Record<string, string> = {
  no_action: "border-soc-line-strong bg-soc-raised text-soc-muted",
  ignore: "border-soc-line-strong bg-soc-raised text-soc-muted",
  log_only: "border-soc-accent/30 bg-soc-accent/10 text-soc-accent",
  create_incident: "border-soc-accent/30 bg-soc-accent/10 text-soc-accent",
  require_approval: "border-soc-amber/30 bg-soc-amber/10 text-soc-amber",
  recommend_block: "border-soc-red/30 bg-soc-red/10 text-soc-red",
  recommend_unblock: "border-soc-green/30 bg-soc-green/10 text-soc-green",
};

const inputClass =
  "w-full rounded-lg border border-soc-line bg-soc-raised px-3 py-2 text-xs text-soc-text focus:border-soc-accent/40 focus:outline-none";
const labelClass =
  "mb-1.5 block font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint";

function single(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", {
        dateStyle: "short",
        timeStyle: "medium",
        timeZone: "UTC",
      }).format(date);
}

function parsePage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

const QUERY_KEYS = ["search", "is_enabled", "action_type", "policy_category", "page"] as const;

function hrefWith(params: SearchParams, overrides: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const key of QUERY_KEYS) {
    const value = single(params, key);
    if (value) search.set(key, value);
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) search.delete(key);
    else search.set(key, value);
  }
  const serialized = search.toString();
  return serialized ? `/policies?${serialized}` : "/policies";
}

function DecisionRow({
  decision,
  canManage,
}: {
  decision: PolicyDecision;
  canManage: boolean;
}) {
  return (
    <tr className="align-top">
      <td className="px-4 py-3">
        <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${decisionStyles[decision.decision_type] ?? decisionStyles.no_action}`}>
          {decision.decision_type}
        </span>
      </td>
      <td className="px-4 py-3 text-xs text-soc-text">{decision.matched_policy_name ?? "—"}</td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
        {decision.wazuh_alert_id ?? decision.alert_id?.slice(0, 8) ?? "—"}
      </td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">{decision.target_ip ?? "—"}</td>
      <td className="max-w-xs px-4 py-3 text-xs text-soc-muted">{decision.reason}</td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase text-soc-muted">{decision.execution_status}</td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-faint">{formatTimestamp(decision.evaluation_timestamp)}</td>
      {canManage ? (
        <td className="whitespace-nowrap px-4 py-3">
          {decision.execution_status === "pending_approval" ? (
            <DecisionActions decisionId={decision.decision_id} />
          ) : (
            <span className="text-[11px] text-soc-faint">—</span>
          )}
        </td>
      ) : null}
    </tr>
  );
}

async function PoliciesDashboard({
  params,
  canManage,
}: {
  params: SearchParams;
  canManage: boolean;
}) {
  const enabledParam = single(params, "is_enabled");
  const query: PolicyQuery = {
    search: single(params, "search"),
    is_enabled: enabledParam === "true" ? true : enabledParam === "false" ? false : undefined,
    action_type: single(params, "action_type"),
    policy_category: single(params, "policy_category"),
    page: parsePage(single(params, "page")),
    page_size: PAGE_SIZE,
    sort_by: "priority",
    sort_order: "desc",
  };

  const [policies, enabledCount, pendingApprovals, evaluations] = await Promise.all([
    listPolicies(query),
    listPolicies({ is_enabled: true, page: 1, page_size: 1 }),
    listEvaluations({ execution_status: "pending_approval", page: 1, page_size: 1 }),
    listEvaluations({ page: 1, page_size: 10 }),
  ]);

  if (!policies) {
    return (
      <section className="soc-panel p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-amber/20 bg-soc-amber/10 text-soc-amber">
            <CircleDashed className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-soc-text">Policies are unavailable</h3>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-soc-muted">
              The control-plane API could not be reached, or the policy query failed.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const hasActiveFilters = QUERY_KEYS.some(
    (key) => key !== "page" && single(params, key),
  );

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total policies" value={String(policies.total)} note="All configured policies (current filter)" icon={ClipboardList} tone="cyan" />
        <MetricCard label="Enabled policies" value={String(enabledCount?.total ?? 0)} note="Evaluated in priority order" icon={ShieldAlert} tone="green" />
        <MetricCard label="Pending approvals" value={String(pendingApprovals?.total ?? 0)} note="Decisions awaiting administrator review" icon={CircleDashed} tone="amber" />
        <MetricCard label="Recorded evaluations" value={String(evaluations?.total ?? 0)} note="Dry-run decisions; nothing executed" icon={Radar} tone="cyan" />
      </div>

      <section className="soc-panel mt-5 p-4" aria-labelledby="evaluate-alert-title">
        <h3 id="evaluate-alert-title" className="text-sm font-semibold text-soc-text">Evaluate an alert</h3>
        <p className="mt-1 text-[11px] leading-5 text-soc-faint">
          Uses the trusted stored alert only. The result is an explainable dry-run decision —
          no firewall action is executed.
        </p>
        <div className="mt-3">
          <EvaluateAlertForm />
        </div>
      </section>

      {canManage ? (
        <section className="soc-panel mt-5 p-4" aria-labelledby="create-policy-title">
          <h3 id="create-policy-title" className="text-sm font-semibold text-soc-text">Create policy</h3>
          <p className="mt-1 text-[11px] leading-5 text-soc-faint">
            Conditions are declarative and validated (AND semantics). Leave advanced conditions
            empty to use the legacy severity/count/window thresholds.
          </p>
          <div className="mt-4">
            <PolicyForm />
          </div>
        </section>
      ) : null}

      <section className="soc-panel mt-5 p-4" aria-labelledby="policy-filters-title">
        <h3 id="policy-filters-title" className="text-sm font-semibold text-soc-text">Filter policies</h3>
        <form method="get" action="/policies" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label htmlFor="search" className={labelClass}>Search name</label>
            <input id="search" name="search" type="text" placeholder="brute force" defaultValue={single(params, "search") ?? ""} className={inputClass} />
          </div>
          <div>
            <label htmlFor="is_enabled" className={labelClass}>Enabled</label>
            <select id="is_enabled" name="is_enabled" defaultValue={enabledParam ?? ""} className={inputClass}>
              <option value="">All</option>
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
          <div>
            <label htmlFor="action_type" className={labelClass}>Action</label>
            <select id="action_type" name="action_type" defaultValue={single(params, "action_type") ?? ""} className={inputClass}>
              <option value="">All actions</option>
              <option value="block_ip">Recommend block</option>
              <option value="unblock_ip">Recommend unblock</option>
              <option value="log_only">Log only</option>
              <option value="ignore">Ignore</option>
              <option value="create_incident">Recommend create incident</option>
            </select>
          </div>
          <div>
            <label htmlFor="policy_category" className={labelClass}>Category</label>
            <input id="policy_category" name="policy_category" type="text" defaultValue={single(params, "policy_category") ?? ""} className={inputClass} />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className="rounded-lg border border-soc-accent/25 bg-soc-accent/[0.08] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:border-soc-accent/40 hover:bg-soc-accent/10">
              Apply filters
            </button>
            {hasActiveFilters ? (
              <Link href="/policies" className="rounded-lg border border-soc-line px-3.5 py-2 text-xs text-soc-muted transition hover:text-soc-text">
                Clear
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      <section className="soc-panel mt-5 overflow-hidden" aria-labelledby="policies-table-title">
        <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
          <ClipboardList className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="policies-table-title" className="text-sm font-semibold text-soc-text">Policies</h3>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            {policies.total} total · page {policies.page} of {Math.max(policies.pages, 1)}
          </span>
        </div>
        {policies.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-soc-muted">
            {hasActiveFilters ? "No policies match the current filters." : "No policies have been created yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-soc-raised font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Name</th>
                  <th scope="col" className="px-4 py-3 font-medium">Action</th>
                  <th scope="col" className="px-4 py-3 font-medium">Priority</th>
                  <th scope="col" className="px-4 py-3 font-medium">Threshold</th>
                  <th scope="col" className="px-4 py-3 font-medium">Approval</th>
                  <th scope="col" className="px-4 py-3 font-medium">Enabled</th>
                  <th scope="col" className="px-4 py-3 font-medium">Version</th>
                  <th scope="col" className="px-4 py-3 font-medium">Last triggered</th>
                  {canManage ? <th scope="col" className="px-4 py-3 font-medium">Manage</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-soc-line/70">
                {policies.items.map((policy) => (
                  <tr key={policy.id} className="align-top">
                    <td className="px-4 py-3">
                      <Link href={`/policies/${policy.id}`} className="text-xs font-medium text-soc-text hover:text-soc-accent">
                        {policy.name}
                      </Link>
                      <p className="mt-0.5 font-mono text-[9px] text-soc-faint">{policy.policy_category ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] uppercase text-soc-muted">{policy.action_type}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-soc-muted">{policy.priority}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-soc-muted">
                      level ≥ {policy.severity_threshold} · {policy.max_alert_count} / {policy.time_window_seconds}s
                    </td>
                    <td className="px-4 py-3 text-xs text-soc-muted">{policy.requires_approval ? "Required" : "Not required"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${policy.is_enabled ? "border-soc-green/30 bg-soc-green/10 text-soc-green" : "border-soc-line-strong bg-soc-raised text-soc-muted"}`}>
                        {policy.is_enabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] text-soc-muted">v{policy.version}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-faint">{formatTimestamp(policy.last_triggered_at)}</td>
                    {canManage ? (
                      <td className="whitespace-nowrap px-4 py-3">
                        <PolicyStatusButtons policy={policy} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-soc-line px-4 py-3 text-xs text-soc-muted">
          <span>Showing {policies.items.length} of {policies.total}</span>
          <div className="flex gap-2">
            {policies.page > 1 ? (
              <Link href={hrefWith(params, { page: String(policies.page - 1) })} className="rounded-lg border border-soc-line px-3 py-1.5 hover:text-soc-text">Previous</Link>
            ) : (
              <span className="rounded-lg border border-soc-line/50 px-3 py-1.5 opacity-50">Previous</span>
            )}
            {policies.page < policies.pages ? (
              <Link href={hrefWith(params, { page: String(policies.page + 1) })} className="rounded-lg border border-soc-line px-3 py-1.5 hover:text-soc-text">Next</Link>
            ) : (
              <span className="rounded-lg border border-soc-line/50 px-3 py-1.5 opacity-50">Next</span>
            )}
          </div>
        </div>
      </section>

      <section className="soc-panel mt-5 overflow-hidden" aria-labelledby="evaluations-title">
        <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
          <Radar className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="evaluations-title" className="text-sm font-semibold text-soc-text">Recent evaluations</h3>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            Dry-run only · nothing executed
          </span>
        </div>
        {!evaluations ? (
          <p className="px-4 py-8 text-center text-sm text-soc-muted">Evaluation history is unavailable.</p>
        ) : evaluations.items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-soc-muted">No evaluations have been recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-soc-raised font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Decision</th>
                  <th scope="col" className="px-4 py-3 font-medium">Policy</th>
                  <th scope="col" className="px-4 py-3 font-medium">Alert</th>
                  <th scope="col" className="px-4 py-3 font-medium">Target IP</th>
                  <th scope="col" className="px-4 py-3 font-medium">Reason</th>
                  <th scope="col" className="px-4 py-3 font-medium">Execution</th>
                  <th scope="col" className="px-4 py-3 font-medium">Evaluated</th>
                  {canManage ? <th scope="col" className="px-4 py-3 font-medium">Approval</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-soc-line/70">
                {evaluations.items.map((decision) => (
                  <DecisionRow key={decision.decision_id} decision={decision} canManage={canManage} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function PoliciesSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 rounded-xl border border-soc-line bg-soc-panel/60" />
        ))}
      </div>
      <div className="h-72 rounded-xl border border-soc-line bg-soc-panel/60" />
    </div>
  );
}

export default async function PoliciesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("policies:read");
  const canManage = user.permissions.includes("policies:manage");
  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Governance"
        title="Response policies"
        description="Versioned, declarative policies evaluated in priority order. Every decision is explainable and dry-run — no action is executed."
        badge="Decision engine"
      />
      <Suspense fallback={<PoliciesSkeleton />}>
        <PoliciesDashboard params={params} canManage={canManage} />
      </Suspense>
    </>
  );
}
