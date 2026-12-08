import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Database,
  LockKeyhole,
  Network,
  ShieldCheck,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";

export const metadata: Metadata = {
  title: "Sign in",
  description: "SOC analyst access to the Automated Incident Response System.",
};

const foundationItems = [
  { label: "FastAPI control plane", value: "Ready", icon: Activity },
  { label: "PostgreSQL configuration", value: "Prepared", icon: Database },
  { label: "Wazuh telemetry", value: "Phase 2", icon: Network },
] as const;

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute left-1/2 top-0 h-px w-[70%] -translate-x-1/2 bg-gradient-to-r from-transparent via-soc-accent/30 to-transparent" />
      <div className="pointer-events-none absolute -left-32 bottom-[-10rem] size-[24rem] rounded-full bg-soc-accent/[0.04] blur-3xl" />

      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-soc-line bg-soc-panel/85 shadow-[0_35px_100px_-45px_rgba(0,0,0,1)] backdrop-blur-xl lg:grid-cols-[1.08fr_0.92fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden border-r border-soc-line bg-[#071018] p-10 lg:flex">
          <div
            className="absolute inset-0 bg-[linear-gradient(rgba(34,211,238,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.035)_1px,transparent_1px)]"
            style={{ backgroundSize: "32px 32px" }}
          />
          <div className="absolute -right-24 top-10 size-72 rounded-full bg-soc-accent/[0.07] blur-3xl" />

          <div className="relative">
            <BrandMark />
            <div className="mt-20 max-w-md">
              <span className="inline-flex items-center gap-2 rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-soc-accent">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Security operations platform
              </span>
              <h1 className="mt-6 text-4xl font-semibold leading-[1.12] tracking-[-0.035em] text-soc-text">
                Detect. Triage.
                <br />
                <span className="text-soc-accent">Respond with control.</span>
              </h1>
              <p className="mt-5 text-sm leading-7 text-soc-muted">
                A centralized incident response workspace for network and web
                security monitoring, built around a strict control-plane
                boundary.
              </p>
            </div>
          </div>

          <div className="relative mt-16 grid gap-2.5">
            {foundationItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-lg border border-soc-line/70 bg-black/20 px-3.5 py-3"
                >
                  <span className="flex items-center gap-2.5 text-xs text-soc-muted">
                    <Icon
                      className="size-3.5 text-soc-faint"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    {item.label}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                    {item.value}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="relative flex flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mb-10 flex items-center justify-between lg:hidden">
            <BrandMark />
            <span className="rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-accent">
              Phase 1
            </span>
          </div>

          <div className="mb-7">
            <p className="soc-kicker">Analyst access</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-soc-text">
              Sign in to AIR/SOC
            </h2>
            <p className="mt-2 text-sm leading-6 text-soc-muted">
              Authentication is a placeholder in Phase 1. No credentials are
              verified or stored.
            </p>
          </div>

          <div className="space-y-4" aria-disabled="true">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-soc-muted">
                Analyst email
              </span>
              <input
                type="email"
                placeholder="analyst@airsoc.local"
                autoComplete="off"
                disabled
                className="w-full rounded-lg border border-soc-line bg-black/20 px-3.5 py-2.5 text-sm text-soc-faint outline-none placeholder:text-soc-faint/60 disabled:cursor-not-allowed"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-soc-muted">
                Password
              </span>
              <div className="relative">
                <input
                  type="password"
                  placeholder="••••••••••••"
                  autoComplete="off"
                  disabled
                  className="w-full rounded-lg border border-soc-line bg-black/20 px-3.5 py-2.5 pr-10 text-sm text-soc-faint outline-none placeholder:text-soc-faint/60 disabled:cursor-not-allowed"
                />
                <LockKeyhole
                  className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-soc-faint/60"
                  aria-hidden="true"
                />
              </div>
            </label>

            <div className="rounded-lg border border-soc-amber/15 bg-soc-amber/[0.05] px-3.5 py-2.5 text-[11px] leading-5 text-soc-amber/90">
              Sign-in is disabled until authentication is implemented. Use the
              dashboard preview below.
            </div>

            <Link
              href="/overview"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-soc-accent/30 bg-soc-accent/10 px-4 py-2.5 text-sm font-medium text-soc-accent transition hover:border-soc-accent/50 hover:bg-soc-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
            >
              Continue to dashboard preview
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <p className="mt-8 border-t border-soc-line/70 pt-5 text-center font-mono text-[9px] uppercase tracking-[0.13em] text-soc-faint">
            Authorized use only · local development
          </p>
        </section>
      </div>
    </main>
  );
}
