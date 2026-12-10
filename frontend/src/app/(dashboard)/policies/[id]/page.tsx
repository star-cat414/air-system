import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CircleDashed, ClipboardList, Radar } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { DecisionActions, PolicyForm } from "@/components/policy-panels";
import { requirePermission } from "@/lib/auth";
import {
  getPolicy,
  getPolicyHistory,
  listEvaluations,
} from "@/services/policies";
import type { CurrentUser, TimelineEvent } from "@/types";

export const metadata: Metadata = {
  title: "Policy",
};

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

function actionLabel(action: string): string {
  return action
    .replace(/^policy\./, "")
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function detailSummary(event: TimelineEvent): string | null {
  if (!event.details) {
    return null;
  }
  const parts = Object.entries(event.details)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`);
  return parts.length ? parts.join(" · ") : null;
}

async function PolicyDetailDashboard({
  policyId,
  user,
}: {
  policyId: string;
  user: CurrentUser;
}) {
  const canManage = user.permissions.includes("policies:manage");
  const [policy, history, evaluations] = await Promise.all([
    getPolicy(policyId),
    getPolicyHistory(policyId),
    listEvaluations({ policy_id: policyId, page: 1, page_size: 10 }),
  ]);

  if (!policy) {
    return (
      <section className="soc-panel p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-amber/20 bg-soc-amber/10 text-soc-amber">
            <CircleDashed className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-soc-text">Policy not found</h3>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-soc-muted">
              This policy does not exist, or the control-plane API could not be reached.
            </p>
            <Link href="/policies" className="mt-3 inline-block text-xs text-soc-accent hover:text-soc-text">
              ← Back to policies
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const overview: Array<[string, string]> = [
    ["Action (decision)", policy.action_type],
    ["Priority", String(policy.priority)],
    ["Severity threshold", `rule level ≥ ${policy.severity_threshold}`],
    ["Alert threshold", `${policy.max_alert_count} per ${policy.time_window_seconds}s`],
    ["Category", policy.policy_category ?? "—"],
    ["Requires approval", policy.requires_approval ? "Yes" : "No"],
    ["Enabled", policy.is_enabled ? "Yes" : "No"],
    ["Version", `v${policy.version}`],
    ["Cooldown", policy.cooldown_seconds ? `${policy.cooldown_seconds}s` : "—"],
    ["Last triggered (UTC)", formatTimestamp(policy.last_triggered_at)],
    ["Created (UTC)", formatTimestamp(policy.created_at)],
    ["Updated (UTC)", formatTimestamp(policy.updated_at)],
  ];

  return (
    <>
      <section className="soc-panel p-4" aria-labelledby="policy-overview-title">
        <div className="flex flex-wrap items-center gap-2">
          <ClipboardList className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="policy-overview-title" className="text-sm font-semibold text-soc-text">{policy.name}</h3>
          <span className={`ml-auto inline-flex rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${policy.is_enabled ? "border-soc-green/30 bg-soc-green/10 text-soc-green" : "border-soc-line-strong bg-soc-raised text-soc-muted"}`}>
            {policy.is_enabled ? "Enabled" : "Disabled"}
          </span>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          {overview.map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">{label}</dt>
              <dd className="mt-1 break-words text-xs text-soc-text">{value}</dd>
            </div>
          ))}
        </dl>
        {policy.description ? (
          <p className="mt-4 whitespace-pre-wrap text-xs leading-5 text-soc-muted">{policy.description}</p>
        ) : null}
        {policy.conditions ? (
          <div className="mt-4">
            <h4 className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">Declarative conditions</h4>
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-soc-line bg-black/30 p-3 text-[10px] leading-5 text-soc-muted">
              {JSON.stringify(policy.conditions, null, 2)}
            </pre>
          </div>
        ) : null}
        {(policy.excluded_source_ips.length > 0 || policy.excluded_destination_ips.length > 0) ? (
          <p className="mt-3 font-mono text-[10px] leading-4 text-soc-faint">
            Excluded sources: {policy.excluded_source_ips.join(", ") || "—"} · destinations:{" "}
            {policy.excluded_destination_ips.join(", ") || "—"}
          </p>
        ) : null}
      </section>

      {canManage ? (
        <section className="soc-panel mt-5 p-4" aria-labelledby="policy-edit-title">
          <h3 id="policy-edit-title" className="text-sm font-semibold text-soc-text">Edit policy</h3>
          <p className="mt-1 text-[11px] leading-5 text-soc-faint">
            Saving increments the policy version; repeat evaluations of the same alert then
            produce a new decision instead of reusing the previous version&apos;s result.
          </p>
          <div className="mt-4">
            <PolicyForm initial={policy} />
          </div>
        </section>
      ) : null}

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="soc-panel p-4" aria-labelledby="policy-history-title">
          <h3 id="policy-history-title" className="text-sm font-semibold text-soc-text">Change history</h3>
          {!history || history.items.length === 0 ? (
            <p className="mt-4 text-xs text-soc-muted">No change history recorded.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {history.items.map((event) => (
                <li key={event.id} className="relative pl-4">
                  <span className="absolute left-0 top-1.5 size-1.5 rounded-full bg-soc-accent" aria-hidden="true" />
                  <p className="text-xs font-medium text-soc-text">{actionLabel(event.action)}</p>
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-soc-faint">
                    {formatTimestamp(event.created_at)} · {event.actor_username ?? "System"}
                  </p>
                  {detailSummary(event) ? (
                    <p className="mt-1 break-words font-mono text-[10px] leading-4 text-soc-muted">{detailSummary(event)}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="soc-panel p-4" aria-labelledby="policy-decisions-title">
          <div className="flex items-center gap-2">
            <Radar className="size-4 text-soc-accent" aria-hidden="true" />
            <h3 id="policy-decisions-title" className="text-sm font-semibold text-soc-text">Recent decisions</h3>
          </div>
          {!evaluations || evaluations.items.length === 0 ? (
            <p className="mt-4 text-xs text-soc-muted">This policy has not produced a decision yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {evaluations.items.map((decision) => (
                <li key={decision.decision_id} className="rounded-lg border border-soc-line/80 bg-soc-raised p-3">
                  <p className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono uppercase tracking-[0.08em] text-soc-accent">{decision.decision_type}</span>
                    <span className="text-soc-muted">{decision.execution_status}</span>
                    {canManage && decision.execution_status === "pending_approval" ? (
                      <span className="ml-auto">
                        <DecisionActions decisionId={decision.decision_id} />
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-soc-muted">{decision.reason}</p>
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-soc-faint">
                    {formatTimestamp(decision.evaluation_timestamp)} · target {decision.target_ip ?? "—"} · alert{" "}
                    {decision.wazuh_alert_id ?? "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default async function PolicyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("policies:read");
  const { id } = await params;

  return (
    <>
      <PageHeader
        eyebrow="Governance"
        title="Policy detail"
        description="Versioned policy configuration, change history and dry-run decisions."
        badge="Decision engine"
        action={
          <Link
            href="/policies"
            className="rounded-lg border border-soc-line px-3.5 py-2 text-xs text-soc-muted transition hover:text-soc-text"
          >
            ← All policies
          </Link>
        }
      />
      <Suspense
        fallback={
          <div className="animate-pulse space-y-5" aria-hidden="true">
            <div className="h-56 rounded-xl border border-soc-line bg-soc-panel/60" />
            <div className="h-80 rounded-xl border border-soc-line bg-soc-panel/60" />
          </div>
        }
      >
        <PolicyDetailDashboard policyId={id} user={user} />
      </Suspense>
    </>
  );
}
