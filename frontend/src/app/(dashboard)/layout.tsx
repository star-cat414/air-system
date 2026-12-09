import { Suspense, type ReactNode } from "react";

import { DashboardShell } from "@/components/dashboard-shell";
import { requireUser } from "@/lib/auth";

async function AuthenticatedShell({ children }: Readonly<{ children: ReactNode }>) {
  const user = await requireUser();
  return <DashboardShell user={user}>{children}</DashboardShell>;
}

function SessionFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="rounded-xl border border-soc-line bg-soc-panel/80 px-5 py-4 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-soc-accent">
          Verifying session
        </p>
        <p className="mt-2 text-sm text-soc-muted">
          Contacting the control plane…
        </p>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense fallback={<SessionFallback />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
