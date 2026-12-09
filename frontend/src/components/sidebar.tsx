"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import {
  canSeeNavigationItem,
  navigationSections,
} from "@/components/navigation";
import type { CurrentUser } from "@/types";

interface SidebarProps {
  user: CurrentUser;
  open: boolean;
  onClose: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({ user, open, onClose, collapsed = false, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const visibleSections = navigationSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        canSeeNavigationItem(item, user.permissions),
      ),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/70 backdrop-blur-sm transition-opacity lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-soc-line bg-[#11182B]/95 shadow-2xl shadow-black/40 backdrop-blur-xl transition-[transform,width] duration-300 ease-out lg:translate-x-0 ${collapsed ? "lg:w-20" : "lg:w-72"} ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Primary navigation"
      >
        <div className="flex h-20 shrink-0 items-center justify-between border-b border-soc-line/80 px-5">
          <BrandMark compact={collapsed} />
          {onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden rounded-lg border border-soc-line p-2 text-soc-muted transition hover:border-soc-line-strong hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent lg:block"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
            >
              {collapsed ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronLeft className="size-4" aria-hidden="true" />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-soc-line p-2 text-soc-muted transition hover:border-soc-line-strong hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-6">
          {visibleSections.map((section) => (
            <div key={section.label}>
              <p className={`mb-2 px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-soc-faint ${collapsed ? "lg:hidden" : ""}`}>
                {section.label}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                          active
                            ? "bg-soc-accent/10 text-soc-text"
                            : "text-soc-muted hover:bg-white/[0.035] hover:text-soc-text"
                        }`}
                      >
                        <span
                          className={`absolute inset-y-2 left-0 w-0.5 rounded-full transition ${
                            active ? "bg-soc-accent" : "bg-transparent"
                          }`}
                        />
                        <Icon
                          className={`size-[17px] shrink-0 ${
                            active
                              ? "text-soc-accent"
                              : "text-soc-faint group-hover:text-soc-muted"
                          }`}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span className={`min-w-0 flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                        <ChevronRight
                          className={`size-3.5 shrink-0 transition ${
                            active
                              ? "text-soc-accent/70"
                              : "text-transparent group-hover:text-soc-faint"
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-soc-line/80 p-4">
          <p className={`mb-3 truncate px-1 text-[11px] text-soc-faint ${collapsed ? "lg:hidden" : ""}`}>
            Signed in as{" "}
            <span className="font-medium text-soc-muted">{user.username}</span>
          </p>
          <div className={`rounded-xl border border-soc-line bg-black/20 p-3.5 ${collapsed ? "lg:hidden" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-medium text-soc-muted">
                <span className="status-pulse size-1.5 rounded-full bg-soc-green" aria-hidden="true" />
                Telemetry
              </span>
              <span className="rounded border border-soc-amber/25 bg-soc-amber/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-soc-amber">
                Phase 10
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-soc-faint">
              Wazuh, incidents, policies and the firewall helper report through the backend.
            </p>
          </div>
          <p className={`mt-3 px-1 font-mono text-[9px] uppercase tracking-[0.16em] text-soc-faint/70 ${collapsed ? "lg:hidden" : ""}`}>
            Control plane · Phase 10
          </p>
        </div>
      </aside>
    </>
  );
}
