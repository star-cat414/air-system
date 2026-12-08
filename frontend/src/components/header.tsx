"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShieldCheck } from "lucide-react";

import { findNavigationItem } from "@/components/navigation";

interface HeaderProps {
  onOpenNavigation: () => void;
}

export function Header({ onOpenNavigation }: HeaderProps) {
  const pathname = usePathname();
  const currentItem = findNavigationItem(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-soc-line/80 bg-soc-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:h-20 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenNavigation}
          className="rounded-lg border border-soc-line bg-soc-panel p-2 text-soc-muted transition hover:border-soc-line-strong hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-soc-faint sm:block">
            SOC console / {currentItem?.label ?? "Workspace"}
          </p>
          <h1 className="truncate text-sm font-semibold text-soc-text sm:text-base">
            {currentItem?.description ?? "Security operations"}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <span className="hidden items-center gap-2 rounded-full border border-soc-line bg-soc-panel px-3 py-1.5 text-[11px] text-soc-muted md:flex">
          <span className="status-pulse size-1.5 rounded-full bg-soc-green" />
          Local environment
        </span>

        <span className="hidden items-center gap-1.5 rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-soc-accent sm:flex">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Phase 1
        </span>

        <Link
          href="/settings"
          className="flex size-9 items-center justify-center rounded-full border border-soc-line-strong bg-soc-raised text-xs font-semibold text-soc-text transition hover:border-soc-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
          aria-label="Open settings"
        >
          AN
        </Link>
      </div>
    </header>
  );
}
