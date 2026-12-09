import type { LucideIcon } from "lucide-react";

export interface StatCardTrend {
  value: string;
  direction: "up" | "down" | "flat";
  label: string;
}

interface StatCardProps {
  label: string;
  value: string;
  note?: string;
  icon: LucideIcon;
  /** Tailwind gradient classes for the icon tile, e.g. "from-blue-500 to-violet-500". */
  gradient: string;
  trend?: StatCardTrend | null;
}

export function StatCard({ label, value, note, icon: Icon, gradient, trend }: StatCardProps) {
  return (
    <article className="soc-panel soc-card-hover group relative overflow-hidden p-4 sm:p-5">
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${gradient}`}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-soc-muted">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-soc-text">{value}</p>
          {note ? <p className="mt-1.5 text-[11px] leading-5 text-soc-faint">{note}</p> : null}
          {trend ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px]">
              <span
                className={`font-mono font-semibold ${
                  trend.direction === "up"
                    ? "text-soc-red"
                    : trend.direction === "down"
                      ? "text-soc-green"
                      : "text-soc-faint"
                }`}
              >
                {trend.direction === "up" ? "▲" : trend.direction === "down" ? "▼" : "■"} {trend.value}
              </span>
              <span className="text-soc-faint">{trend.label}</span>
            </p>
          ) : null}
        </div>
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${gradient}`}
        >
          <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}
