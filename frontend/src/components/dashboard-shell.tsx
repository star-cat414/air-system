"use client";

import type { ReactNode } from "react";

import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
import { useDisclosure } from "@/hooks/use-disclosure";
import type { CurrentUser } from "@/types";

interface DashboardShellProps {
  user: CurrentUser;
  children: ReactNode;
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const navigation = useDisclosure();

  return (
    <div className="min-h-screen lg:pl-72">
      <Sidebar user={user} open={navigation.isOpen} onClose={navigation.close} />

      <div className="flex min-h-screen flex-col">
        <Header user={user} onOpenNavigation={navigation.open} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1480px]">{children}</div>
        </main>
        <footer className="border-t border-soc-line/60 px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-2 font-mono text-[10px] uppercase tracking-[0.13em] text-soc-faint sm:flex-row sm:items-center sm:justify-between">
            <span>AIR/SOC · Automated Incident Response System</span>
            <span>Authenticated control plane · Phase 3</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
