const SEVERITY_STYLES: Record<string, string> = {
  critical: "border-red-400/30 bg-red-500/10 text-red-400",
  high: "border-orange-400/30 bg-orange-500/10 text-orange-300",
  medium: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
  low: "border-blue-400/30 bg-blue-500/10 text-blue-300",
  informational: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  info: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};

export function severityBadgeClass(severity: string): string {
  return SEVERITY_STYLES[severity.toLowerCase()] ?? SEVERITY_STYLES.info;
}

export function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${severityBadgeClass(severity)}`}
    >
      {severity}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  new: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
  open: "border-blue-400/30 bg-blue-500/10 text-blue-300",
  investigating: "border-orange-400/30 bg-orange-500/10 text-orange-300",
  resolved: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
  closed: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  active: "border-red-400/30 bg-red-500/10 text-red-400",
  succeeded: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
  failed: "border-red-400/30 bg-red-500/10 text-red-400",
  skipped: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  pending: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
  pending_approval: "border-orange-400/30 bg-orange-500/10 text-orange-300",
  approved: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
  rejected: "border-red-400/30 bg-red-500/10 text-red-400",
  not_applicable: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  executing: "border-blue-400/30 bg-blue-500/10 text-blue-300",
  unblocked: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  expired: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};

export function statusBadgeClass(status: string): string {
  return STATUS_STYLES[status.toLowerCase()] ?? STATUS_STYLES.closed;
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${statusBadgeClass(status)}`}
    >
      {label ?? status}
    </span>
  );
}

export function severityForLevel(level: number): string {
  if (level >= 12) return "critical";
  if (level >= 8) return "high";
  if (level >= 4) return "medium";
  return "low";
}
