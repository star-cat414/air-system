"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, ShieldCheck } from "lucide-react";

import { findNavigationItem } from "@/components/navigation";
import { logout } from "@/services/auth";
import type { CurrentUser } from "@/types";

interface HeaderProps {
  user: CurrentUser;
  onOpenNavigation: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  administrator: "Admin",
  analyst: "Analyst",
  operator: "Operator",
  viewer: "Viewer",
};

function displayName(user: CurrentUser): string {
  return user.username;
}

function initials(user: CurrentUser): string {
  const parts = user.username.split(/[._\-\s]+/).filter(Boolean);
  const value = parts.length > 1
    ? `${parts[0][0]}${parts[1][0]}`
    : user.username.slice(0, 2);
  return value.toUpperCase();
}

export function Header({ user, onOpenNavigation }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const currentItem = findNavigationItem(pathname);
  const [signingOut, setSigningOut] = useState(false);
  const roleLabel = ROLE_LABELS[user.roles[0]?.name ?? ""] ?? user.roles[0]?.name ?? "Member";
  const canManageSettings = user.permissions.includes("system:settings");

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // Clear the local route even if the API cannot be reached; the session
      // cookie remains HttpOnly and can be replaced on the next sign-in.
    } finally {
      router.replace("/login");
      router.refresh();
      setSigningOut(false);
    }
  }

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
          {displayName(user)}
        </span>

        <span className="hidden items-center gap-1.5 rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-soc-accent sm:flex">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          {roleLabel}
        </span>

        {canManageSettings ? (
          <Link
            href="/settings"
            title="Open settings"
            className="flex size-9 items-center justify-center rounded-full border border-soc-line-strong bg-soc-raised text-xs font-semibold text-soc-text transition hover:border-soc-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
            aria-label="Open settings"
          >
            {initials(user)}
          </Link>
        ) : (
          <span
            className="flex size-9 items-center justify-center rounded-full border border-soc-line-strong bg-soc-raised text-xs font-semibold text-soc-text"
            title={displayName(user)}
          >
            {initials(user)}
          </span>
        )}

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex items-center gap-2 rounded-lg border border-soc-line bg-soc-panel px-2.5 py-2 text-soc-muted transition hover:border-soc-line-strong hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent disabled:cursor-wait disabled:opacity-60"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="hidden text-xs font-medium sm:inline">
            {signingOut ? "Signing out…" : "Sign out"}
          </span>
        </button>
      </div>
    </header>
  );
}
