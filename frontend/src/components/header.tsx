"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, Clock, LogOut, Menu, Search, Settings, ShieldCheck, X } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { findNavigationItem } from "@/components/navigation";
import { notificationHref } from "@/lib/notification-links";
import { logout } from "@/services/auth";
import type { CurrentUser, NotificationItem } from "@/types";

export interface HeaderNotification {
  id: string;
  label: string;
  meta: string;
  href: string;
}

export interface HeaderNotifications {
  pendingApprovals: number;
  expiringSoon: number;
  recent: HeaderNotification[];
  /** Phase 13: the signed-in user's own persisted notifications. */
  myUnread?: number;
  myRecent?: NotificationItem[];
}

interface HeaderProps {
  user: CurrentUser;
  onOpenNavigation: () => void;
  notifications?: HeaderNotifications;
}

const ROLE_LABELS: Record<string, string> = {
  administrator: "Admin",
  analyst: "Analyst",
  operator: "Operator",
  viewer: "Viewer",
};

function initials(user: CurrentUser): string {
  const parts = user.username.split(/[._\-\s]+/).filter(Boolean);
  const value = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : user.username.slice(0, 2);
  return value.toUpperCase();
}

function subscribeClock(callback: () => void): () => void {
  const timer = window.setInterval(callback, 1_000);
  return () => window.clearInterval(timer);
}

function getClockSnapshot(): number {
  return Math.floor(Date.now() / 1_000);
}

function getServerClockSnapshot(): number | null {
  return null;
}

/** Live WebSocket connection indicator (reconnects with backoff). */
function LiveConnectionPill() {
  const [state, setState] = useState<"connecting" | "live" | "offline">("connecting");

  useEffect(() => {
    let alive = true;
    let socket: WebSocket | null = null;
    let retryTimer: number | null = null;
    let backoff = 1000;
    const connect = () => {
      if (!alive) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws/security-events`);
      setState("connecting");
      socket.onopen = () => {
        if (!alive) return;
        backoff = 1000;
        setState("live");
      };
      socket.onmessage = () => {
        if (alive) setState("live");
      };
      socket.onclose = () => {
        if (!alive) return;
        setState("offline");
        retryTimer = window.setTimeout(connect, backoff);
        backoff = Math.min(backoff * 2, 30000);
      };
      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          // already closing
        }
      };
    };
    connect();
    return () => {
      alive = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      try {
        socket?.close();
      } catch {
        // already closed
      }
    };
  }, []);

  const styles = {
    live: "border-green-400/30 bg-green-500/10 text-green-600",
    connecting: "border-amber-400/30 bg-amber-500/10 text-amber-600",
    offline: "border-red-400/30 bg-red-500/10 text-red-600",
  }[state];
  const dot = { live: "bg-green-500 status-pulse", connecting: "bg-amber-500", offline: "bg-red-500" }[state];
  const label = { live: "Live", connecting: "Connecting", offline: "Offline" }[state];
  return (
    <span
      className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] sm:inline-flex ${styles}`}
      title="Real-time security event stream"
    >
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

function LiveClock() {
  const epochSeconds = useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getServerClockSnapshot,
  );

  if (epochSeconds == null) {
    return null;
  }

  const now = new Date(epochSeconds * 1_000);

  const label = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(now);

  return (
    <span
      className="hidden items-center gap-1.5 rounded-full border border-soc-line bg-soc-panel px-3 py-1.5 font-mono text-[10px] tracking-[0.08em] text-soc-muted xl:flex"
      title={now.toString()}
      aria-label={`Current time ${label}`}
    >
      <Clock className="size-3.5 text-soc-accent" aria-hidden="true" />
      {label}
    </span>
  );
}

export function Header({ user, onOpenNavigation, notifications }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const currentItem = findNavigationItem(pathname);
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const roleLabel = ROLE_LABELS[user.roles[0]?.name ?? ""] ?? user.roles[0]?.name ?? "Member";
  const legacyCount = (notifications?.pendingApprovals ?? 0) + (notifications?.expiringSoon ?? 0);
  const [myUnread, setMyUnread] = useState<number | null>(notifications?.myUnread ?? null);
  const [myRecent, setMyRecent] = useState<NotificationItem[]>(notifications?.myRecent ?? []);
  const [toast, setToast] = useState<NotificationItem | null>(null);
  const seenIds = useRef<Set<string>>(new Set((notifications?.myRecent ?? []).map((item) => item.id)));
  const lastUnread = useRef<number>(notifications?.myUnread ?? 0);
  const badgeCount = myUnread ?? legacyCount;
  const isDetail = Boolean(currentItem && pathname !== currentItem.href);

  // Phase 13 controlled polling (20s, paused while the tab is hidden):
  // refreshes the unread badge without reloading the dashboard and toasts
  // only genuinely new critical/high notifications (seen-id guarded).
  useEffect(() => {
    let cancelled = false;
    async function poll() {
      if (document.visibilityState === "hidden") return;
      try {
        const countResponse = await fetch("/api/notifications/unread-count", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!countResponse.ok || cancelled) return;
        const payload = (await countResponse.json()) as { unread_count?: number };
        const count = payload.unread_count ?? 0;
        setMyUnread(count);
        if (count > lastUnread.current) {
          const listResponse = await fetch("/api/notifications?page_size=5", {
            credentials: "same-origin",
            cache: "no-store",
          });
          if (listResponse.ok && !cancelled) {
            const list = (await listResponse.json()) as { items?: NotificationItem[] };
            const items = list.items ?? [];
            setMyRecent(items);
            const fresh = items.find(
              (item) =>
                !seenIds.current.has(item.id) &&
                (item.severity === "critical" || item.severity === "high"),
            );
            for (const item of items) seenIds.current.add(item.id);
            if (fresh) setToast(fresh);
          }
        } else {
          lastUnread.current = count;
        }
        if (!cancelled && count > lastUnread.current) lastUnread.current = count;
      } catch {
        // Backend temporarily unreachable: keep last known state, retry next poll.
      }
    }
    const timer = window.setInterval(() => void poll(), 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // Clear the local route even if the API cannot be reached.
    } finally {
      router.replace("/login");
      router.refresh();
      setSigningOut(false);
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = searchText.trim();
    if (!value) return;
    const looksLikeIp = /^[0-9a-fA-F:.]+$/.test(value) && (value.includes(".") || value.includes(":"));
    router.push(
      looksLikeIp
        ? `/alerts?source_ip=${encodeURIComponent(value)}`
        : `/incidents?search=${encodeURIComponent(value)}`,
    );
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-soc-line/80 bg-soc-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:h-20 lg:px-8">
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
          <nav aria-label="Breadcrumb" className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-soc-faint sm:block">
            SOC console
            {currentItem ? (
              <>
                <span aria-hidden="true"> / </span>
                <span className="text-soc-muted">{currentItem.label}</span>
                {isDetail ? (
                  <>
                    <span aria-hidden="true"> / </span>
                    <span className="text-soc-accent">Detail</span>
                  </>
                ) : null}
              </>
            ) : null}
          </nav>
          <h1 className="truncate text-sm font-semibold text-soc-text sm:text-base">
            {currentItem?.description ?? "Security operations"}
          </h1>
        </div>
      </div>

      <form onSubmit={handleSearch} role="search" className="relative hidden min-w-44 flex-1 max-w-xs md:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-soc-faint" aria-hidden="true" />
        <input
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          type="search"
          placeholder="Search incidents or IP…"
          aria-label="Global search"
          className="w-full rounded-full border border-soc-line bg-soc-panel py-2 pl-9 pr-3 text-xs text-soc-text placeholder:text-soc-faint focus:border-soc-accent/50 focus:outline-none"
        />
      </form>

      <div className="flex shrink-0 items-center gap-2.5">
        <LiveConnectionPill />
        <LiveClock />
        <span className="hidden items-center gap-1.5 rounded-full border border-soc-accent/20 bg-soc-accent/[0.06] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-soc-accent xl:flex">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          {roleLabel}
        </span>

        <ThemeToggle />

        <div
          className="relative"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setBellOpen(false);
            }
          }}
        >
          <button
            type="button"
            onClick={() => setBellOpen((open) => !open)}
            aria-label={`Notifications${badgeCount ? ` (${badgeCount} pending)` : ""}`}
            aria-expanded={bellOpen}
            className="relative flex size-9 items-center justify-center rounded-full border border-soc-line bg-soc-panel text-soc-muted transition hover:border-soc-accent/40 hover:text-soc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
          >
            <Bell className="size-4" aria-hidden="true" />
            {badgeCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-violet-500 px-1 font-mono text-[8px] font-bold text-white">
                {badgeCount}
              </span>
            ) : null}
          </button>
          {bellOpen ? (
            <div className="soc-panel absolute right-0 top-full z-50 mt-2 w-80 p-2 shadow-2xl">
              <p className="px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-soc-faint">
                Notifications
              </p>
              {notifications && (notifications.pendingApprovals > 0 || notifications.expiringSoon > 0) ? (
                <>
                  {notifications.pendingApprovals > 0 ? (
                    <Link href="/response" onClick={() => setBellOpen(false)} className="block rounded-lg px-2 py-2 text-xs text-soc-text hover:bg-soc-raised">
                      {notifications.pendingApprovals} response approval(s) pending
                      <span className="block text-[10px] text-soc-faint">Open Response Center →</span>
                    </Link>
                  ) : null}
                  {notifications.expiringSoon > 0 ? (
                    <Link href="/firewall" onClick={() => setBellOpen(false)} className="block rounded-lg px-2 py-2 text-xs text-soc-text hover:bg-soc-raised">
                      {notifications.expiringSoon} block(s) expire within 1 hour
                      <span className="block text-[10px] text-soc-faint">Open Firewall →</span>
                    </Link>
                  ) : null}
                </>
              ) : null}
              {myRecent.length ? (
                <ul className="mt-1 divide-y divide-soc-line/60" aria-label="Your latest notifications">
                  {myRecent.slice(0, 5).map((item) => (
                    <li key={item.id}>
                      <Link href={notificationHref(item)} onClick={() => setBellOpen(false)} className="block rounded-lg px-2 py-2 text-xs text-soc-muted hover:bg-soc-raised hover:text-soc-text">
                        <span className="flex items-center gap-2">
                          <span className={`size-1.5 shrink-0 rounded-full ${item.severity === "critical" ? "bg-red-400" : item.severity === "high" ? "bg-orange-400" : "bg-soc-accent"}`} aria-hidden="true" />
                          <span className="truncate font-medium text-soc-text">{item.title}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-soc-faint">{item.description}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href="/notifications" onClick={() => setBellOpen(false)} className="block px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-accent hover:text-soc-text">
                Open notification center →
              </Link>
              {notifications?.recent.length ? (
                <ul className="mt-1 divide-y divide-soc-line/60">
                  {notifications.recent.slice(0, 5).map((item) => (
                    <li key={item.id}>
                      <Link href={item.href} onClick={() => setBellOpen(false)} className="block rounded-lg px-2 py-2 text-xs text-soc-muted hover:bg-soc-raised hover:text-soc-text">
                        {item.label}
                        <span className="block font-mono text-[9px] text-soc-faint">{item.meta}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-3 text-[11px] text-soc-faint">
                  {notifications ? "No pending approvals or recent responses." : "Notifications unavailable."}
                </p>
              )}
            </div>
          ) : null}
        </div>

        <div
          className="relative"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setMenuOpen(false);
            }
          }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-1.5 rounded-full border border-soc-line-strong bg-soc-raised py-1 pl-1 pr-2 text-xs font-semibold text-soc-text transition hover:border-soc-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soc-accent"
            aria-label={`Account menu for ${user.username}`}
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-[10px] text-white">
              {initials(user)}
            </span>
            <ChevronDown className="size-3.5 text-soc-faint" aria-hidden="true" />
          </button>
          {menuOpen ? (
            <div className="soc-panel absolute right-0 top-full z-50 mt-2 w-64 p-2 shadow-2xl" role="menu">
              <div className="border-b border-soc-line/70 px-2 py-2">
                <p className="truncate text-xs font-semibold text-soc-text">{user.username}</p>
                <p className="truncate text-[10px] text-soc-faint">{user.email}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-soc-accent">{roleLabel}</p>
              </div>
              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-soc-muted hover:bg-soc-raised hover:text-soc-text"
              >
                <Settings className="size-3.5" aria-hidden="true" /> Profile & settings
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs text-soc-muted transition hover:bg-soc-raised hover:text-soc-red disabled:opacity-60"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {toast ? (
        <div
          role="status"
          className="soc-panel fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] p-3 shadow-2xl"
        >
          <div className="flex items-start gap-2">
            <Bell className={`mt-0.5 size-4 shrink-0 ${toast.severity === "critical" ? "text-soc-red" : "text-orange-600"}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-soc-text">{toast.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-soc-muted">{toast.description}</p>
              <Link href={notificationHref(toast)} onClick={() => setToast(null)} className="mt-1 inline-block text-[11px] font-medium text-soc-accent hover:text-soc-text">
                View details →
              </Link>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="shrink-0 rounded-md p-1 text-soc-muted transition hover:text-soc-text"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
