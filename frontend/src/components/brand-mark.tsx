import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/overview"
      className="group flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-soc-accent"
      aria-label="AIR/SOC overview"
    >
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-soc-accent/35 bg-soc-accent/10 text-soc-accent shadow-[0_6px_16px_-8px_rgba(37,99,235,0.45)]">
        <ShieldCheck className="size-5" strokeWidth={1.8} aria-hidden="true" />
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full border border-soc-bg bg-soc-green" />
      </span>
      {!compact ? (
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold tracking-[0.18em] text-soc-text">
            AIR<span className="text-soc-accent">/</span>SOC
          </span>
          <span className="block truncate text-[10px] font-medium uppercase tracking-[0.15em] text-soc-faint">
            Incident Response
          </span>
        </span>
      ) : null}
    </Link>
  );
}
