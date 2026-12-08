import Link from "next/link";
import { ArrowRight, Check, CircleDashed, type LucideIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";

interface PlaceholderPageProps {
  eyebrow: string;
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
  capabilities: string[];
  integrationTarget: string;
}

export function PlaceholderPage({
  eyebrow,
  title,
  description,
  phase,
  icon: Icon,
  capabilities,
  integrationTarget,
}: PlaceholderPageProps) {
  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        badge={phase}
        action={
          <Link
            href="/system-health"
            className="inline-flex items-center gap-2 rounded-lg border border-soc-line-strong bg-soc-panel px-3.5 py-2 text-xs font-medium text-soc-muted transition hover:border-soc-accent/30 hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
          >
            System health
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="soc-panel relative overflow-hidden p-6 sm:p-8">
          <div className="absolute right-0 top-0 size-48 bg-[radial-gradient(circle_at_top_right,rgba(34,211,238,0.08),transparent_65%)]" />
          <div className="relative">
            <span className="flex size-11 items-center justify-center rounded-xl border border-soc-accent/20 bg-soc-accent/10 text-soc-accent">
              <Icon className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.15em] text-soc-faint">
              Module scaffolded
            </p>
            <h3 className="mt-2 text-lg font-semibold text-soc-text">
              Interface ready for the next phase
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-soc-muted">
              This route is part of the Phase 1 navigation foundation. It does
              not read live security data, execute firewall changes, or claim
              operational status. Backend behavior will be added behind the
              FastAPI API boundary.
            </p>

            <div className="mt-7 border-t border-soc-line/70 pt-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-soc-faint">
                Planned capabilities
              </p>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {capabilities.map((capability) => (
                  <li
                    key={capability}
                    className="flex items-start gap-2.5 rounded-lg border border-soc-line/70 bg-black/10 px-3 py-2.5 text-xs leading-5 text-soc-muted"
                  >
                    <Check
                      className="mt-0.5 size-3.5 shrink-0 text-soc-faint"
                      aria-hidden="true"
                    />
                    {capability}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <aside className="space-y-5">
          <section className="soc-panel p-5">
            <p className="soc-kicker">Implementation state</p>
            <div className="mt-4 space-y-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-soc-green/20 bg-soc-green/10 text-soc-green">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-medium text-soc-text">
                    Route and layout
                  </p>
                  <p className="mt-0.5 text-[11px] leading-5 text-soc-faint">
                    Navigation, responsive shell and placeholders are complete.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-soc-amber/20 bg-soc-amber/10 text-soc-amber">
                  <CircleDashed className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-medium text-soc-text">
                    {phase} implementation
                  </p>
                  <p className="mt-0.5 text-[11px] leading-5 text-soc-faint">
                    Not started. Requires a defined API contract and tests.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="soc-panel border-soc-accent/15 p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-soc-accent">
              Integration target
            </p>
            <p className="mt-2.5 text-xs leading-6 text-soc-muted">
              {integrationTarget}
            </p>
            <p className="mt-3 border-t border-soc-line/70 pt-3 text-[10px] leading-5 text-soc-faint">
              All infrastructure access remains server-side through FastAPI.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
