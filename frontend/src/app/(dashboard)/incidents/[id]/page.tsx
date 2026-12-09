import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CircleDashed, Radar, ScrollText, ShieldAlert } from "lucide-react";

import {
  AssociateAlertsForm,
  IncidentAssignForm,
  IncidentEditForm,
  IncidentNoteForm,
  IncidentStatusForm,
  RemoveAlertButton,
} from "@/components/incident-panels";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { getIncident, listAssignableUsers } from "@/services/incidents";
import type { CurrentUser, TimelineEvent } from "@/types";

export const metadata: Metadata = {
  title: "Incident",
};

const severityStyles: Record<string, string> = {
  critical: "border-soc-red/30 bg-soc-red/10 text-soc-red",
  high: "border-soc-amber/30 bg-soc-amber/10 text-soc-amber",
  medium: "border-soc-accent/30 bg-soc-accent/10 text-soc-accent",
  low: "border-soc-line-strong bg-black/20 text-soc-muted",
};

const statusStyles: Record<string, string> = {
  new: "border-soc-amber/30 bg-soc-amber/10 text-soc-amber",
  open: "border-soc-accent/30 bg-soc-accent/10 text-soc-accent",
  investigating: "border-soc-amber/30 bg-soc-amber/10 text-soc-amber",
  resolved: "border-soc-green/30 bg-soc-green/10 text-soc-green",
  closed: "border-soc-line-strong bg-black/20 text-soc-muted",
};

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

function actionLabel(action: string): string {
  return action
    .replace(/^incident\./, "")
    .split(".")
    .join(" ")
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
    .map(([key, value]) => {
      const rendered = Array.isArray(value) ? value.join(", ") : String(value);
      return `${key}: ${rendered.length > 120 ? `${rendered.slice(0, 120)}…` : rendered}`;
    });
  return parts.length ? parts.join(" · ") : null;
}

async function IncidentDetailDashboard({
  incidentId,
  user,
}: {
  incidentId: string;
  user: CurrentUser;
}) {
  const canUpdate = user.permissions.includes("incidents:update");
  const canAssign = user.permissions.includes("incidents:assign");
  const canNote =
    canUpdate || user.roles.some((role) => role.name === "operator");

  const [incident, assignableUsers] = await Promise.all([
    getIncident(incidentId),
    canAssign ? listAssignableUsers() : Promise.resolve([]),
  ]);

  if (!incident) {
    return (
      <section className="soc-panel p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-soc-amber/20 bg-soc-amber/10 text-soc-amber">
            <CircleDashed className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-soc-text">Incident not found</h3>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-soc-muted">
              This incident does not exist, or the control-plane API could not be reached.
            </p>
            <Link href="/incidents" className="mt-3 inline-block text-xs text-soc-accent hover:text-soc-text">
              ← Back to incidents
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const overview: Array<[string, string]> = [
    ["Incident number", incident.incident_number ?? "—"],
    ["Severity", incident.severity],
    ["Status", incident.status],
    ["Type", incident.incident_type],
    ["Detection source", incident.detection_source ?? "—"],
    ["Protocol", incident.protocol ?? "—"],
    ["Source IP", incident.source_ip ?? "—"],
    ["Destination IP", incident.destination_ip ?? "—"],
    [
      "Assigned user",
      incident.assigned_user
        ? `${incident.assigned_user.username} (${incident.assigned_user.roles.join(", ")})`
        : "Unassigned",
    ],
    ["First seen (UTC)", formatTimestamp(incident.first_seen)],
    ["Last seen (UTC)", formatTimestamp(incident.last_seen)],
    ["Resolved at (UTC)", formatTimestamp(incident.resolved_at)],
    ["Closed at (UTC)", formatTimestamp(incident.closed_at)],
    ["Created (UTC)", formatTimestamp(incident.created_at)],
    ["Updated (UTC)", formatTimestamp(incident.updated_at)],
    ["Associated alerts", String(incident.alert_count)],
  ];

  return (
    <>
      <section className="soc-panel p-4" aria-labelledby="incident-overview-title">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldAlert className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="incident-overview-title" className="text-sm font-semibold text-soc-text">
            {incident.incident_number ?? "Incident"} overview
          </h3>
          <span className={`ml-auto inline-flex rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${severityStyles[incident.severity] ?? severityStyles.low}`}>
            {incident.severity}
          </span>
          <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${statusStyles[incident.status] ?? statusStyles.open}`}>
            {incident.status}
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

        {incident.description ? (
          <div className="mt-5">
            <h4 className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">Description</h4>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-soc-muted">{incident.description}</p>
          </div>
        ) : null}
        {incident.resolution_summary ? (
          <div className="mt-4 rounded-lg border border-soc-green/20 bg-soc-green/[0.06] p-3">
            <h4 className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-green">Resolution summary</h4>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-soc-text">{incident.resolution_summary}</p>
          </div>
        ) : null}
      </section>

      {canUpdate || canAssign ? (
        <section className="soc-panel mt-5 p-4" aria-labelledby="incident-actions-title">
          <h3 id="incident-actions-title" className="text-sm font-semibold text-soc-text">
            Incident actions
          </h3>
          {canUpdate ? (
            <div className="mt-4">
              <IncidentStatusForm
                incidentId={incident.id}
                currentStatus={incident.status}
                allowedStatuses={incident.allowed_statuses}
              />
            </div>
          ) : null}
          {canAssign ? (
            <div className="mt-5 border-t border-soc-line pt-4">
              <IncidentAssignForm
                incidentId={incident.id}
                currentAssigneeId={incident.assigned_user_id}
                assignableUsers={assignableUsers}
              />
            </div>
          ) : null}
          {canUpdate ? (
            <div className="mt-5 border-t border-soc-line pt-4">
              <h4 className="mb-3 text-xs font-medium text-soc-text">Edit details</h4>
              <IncidentEditForm incident={incident} />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="soc-panel mt-5 overflow-hidden" aria-labelledby="incident-alerts-title">
        <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
          <Radar className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 id="incident-alerts-title" className="text-sm font-semibold text-soc-text">
            Associated alerts
          </h3>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            {incident.alerts.length} stored
          </span>
        </div>
        {incident.alerts.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-soc-muted">
            No alerts are associated with this incident yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-black/20 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Timestamp</th>
                  <th scope="col" className="px-4 py-3 font-medium">Severity</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rule</th>
                  <th scope="col" className="px-4 py-3 font-medium">Description</th>
                  <th scope="col" className="px-4 py-3 font-medium">Source → Destination</th>
                  <th scope="col" className="px-4 py-3 font-medium">Agent</th>
                  {canUpdate ? <th scope="col" className="px-4 py-3 font-medium">Action</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-soc-line/70">
                {incident.alerts.map((alert) => (
                  <tr key={alert.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-faint">{formatTimestamp(alert.alert_timestamp)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${severityStyles[alert.severity]}`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                      {alert.rule_id}
                      <span className="block text-soc-faint">level {alert.rule_level}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/alerts?alert=${alert.id}`} className="max-w-md text-xs font-medium text-soc-text hover:text-soc-accent">
                        {alert.rule_description}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-soc-muted">
                      {alert.source_ip ?? "—"} → {alert.destination_ip ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-soc-muted">{alert.agent_name ?? "—"}</td>
                    {canUpdate ? (
                      <td className="px-4 py-3">
                        <RemoveAlertButton incidentId={incident.id} alertRef={alert.id} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canUpdate ? (
          <div className="border-t border-soc-line px-4 py-4">
            <AssociateAlertsForm incidentId={incident.id} />
          </div>
        ) : null}
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="soc-panel p-4" aria-labelledby="incident-notes-title">
          <div className="flex items-center gap-2">
            <ScrollText className="size-4 text-soc-accent" aria-hidden="true" />
            <h3 id="incident-notes-title" className="text-sm font-semibold text-soc-text">
              Investigation notes
            </h3>
            <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
              Append-only
            </span>
          </div>
          {incident.notes.length === 0 ? (
            <p className="mt-4 text-xs text-soc-muted">No investigation notes yet.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {incident.notes.map((note) => (
                <li key={note.id} className="rounded-lg border border-soc-line/80 bg-black/15 p-3">
                  <p className="flex flex-wrap gap-x-2 text-[10px] text-soc-faint">
                    <span className="font-medium text-soc-text">{note.author_username ?? "Unknown user"}</span>
                    <span>{formatTimestamp(note.created_at)}</span>
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-soc-muted">{note.content}</p>
                </li>
              ))}
            </ol>
          )}
          {canNote ? (
            <div className="mt-4 border-t border-soc-line pt-4">
              <IncidentNoteForm incidentId={incident.id} />
            </div>
          ) : null}
        </section>

        <section className="soc-panel p-4" aria-labelledby="incident-timeline-title">
          <div className="flex items-center gap-2">
            <Radar className="size-4 text-soc-accent" aria-hidden="true" />
            <h3 id="incident-timeline-title" className="text-sm font-semibold text-soc-text">
              Timeline
            </h3>
            <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
              {incident.timeline.length} events
            </span>
          </div>
          {incident.timeline.length === 0 ? (
            <p className="mt-4 text-xs text-soc-muted">No timeline events recorded.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {incident.timeline.map((event) => (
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
      </div>
    </>
  );
}

function IncidentSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="h-56 rounded-xl border border-soc-line bg-soc-panel/60" />
      <div className="h-80 rounded-xl border border-soc-line bg-soc-panel/60" />
    </div>
  );
}

export default async function IncidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("incidents:read");
  const { id } = await params;

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Incident detail"
        description="Overview, associated alerts, investigation notes and the full incident timeline."
        badge="Phase 6"
        action={
          <Link
            href="/incidents"
            className="rounded-lg border border-soc-line px-3.5 py-2 text-xs text-soc-muted transition hover:text-soc-text"
          >
            ← All incidents
          </Link>
        }
      />
      <Suspense fallback={<IncidentSkeleton />}>
        <IncidentDetailDashboard incidentId={id} user={user} />
      </Suspense>
    </>
  );
}
