import type { LucideIcon } from "lucide-react";

type MetricTone = "cyan" | "green" | "amber" | "red";

interface MetricCardProps {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone?: MetricTone;
}

const toneStyles: Record<MetricTone, string> = {
  cyan: "border-soc-accent/20 bg-soc-accent/10 text-soc-accent",
  green: "border-soc-green/20 bg-soc-green/10 text-soc-green",
  amber: "border-soc-amber/20 bg-soc-amber/10 text-soc-amber",
  red: "border-soc-red/20 bg-soc-red/10 text-soc-red",
};

const gradientStyles: Record<MetricTone, string> = {
  cyan: "from-blue-500 via-violet-500 to-cyan-400",
  green: "from-emerald-500 to-teal-300",
  amber: "from-amber-500 to-orange-400",
  red: "from-red-500 to-rose-400",
};

export function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "cyan",
}: MetricCardProps) {
  return (
    <article className="soc-panel soc-card-hover group relative overflow-hidden p-4 sm:p-5">
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${gradientStyles[tone]}`}
      />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-soc-muted">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-soc-text">
            {value}
          </p>
        </div>
        <span
          className={`flex size-9 items-center justify-center rounded-lg border ${toneStyles[tone]}`}
        >
          <Icon className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-soc-faint">{note}</p>
      <span className="absolute inset-x-5 bottom-0 h-px bg-gradient-to-r from-transparent via-soc-line-strong to-transparent opacity-0 transition group-hover:opacity-100" />
    </article>
  );
}
