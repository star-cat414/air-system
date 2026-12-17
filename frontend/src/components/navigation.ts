import {
  Activity,
  AppWindow,
  BellRing,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  Network,
  Settings,
  ShieldAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { NavigationItem } from "@/types";

export interface NavItem extends NavigationItem {
  icon: LucideIcon;
  /** UI hint only. FastAPI still enforces every permission. */
  requiredPermissions?: string[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

/**
 * Consolidated SOC navigation (Phase 19): nine destinations. The richer
 * specialist pages (firewall, policies, AI intelligence, rules, threat
 * intel, telegram, audit logs, …) remain reachable by URL and from the
 * Tools / Settings hubs — navigation is simplified, no functionality lost.
 */
export const navigationSections: NavSection[] = [
  {
    label: "SOC",
    items: [
      {
        label: "Overview",
        href: "/overview",
        description: "Central security overview",
        icon: LayoutDashboard,
      },
      {
        label: "Network Monitoring",
        href: "/network",
        description: "Live traffic, Suricata and connections",
        icon: Network,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Web Monitoring",
        href: "/web-security",
        description: "School portal web attacks via Nginx",
        icon: AppWindow,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Security Testing",
        href: "/security-testing",
        description: "Authorized ping, nmap, nikto and hydra tests",
        icon: FlaskConical,
        requiredPermissions: ["system:settings"],
      },
      {
        label: "Security Alerts",
        href: "/alerts",
        description: "Unified alert queue from all tools",
        icon: BellRing,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Incidents",
        href: "/incidents",
        description: "Correlated incidents and investigation",
        icon: ShieldAlert,
        requiredPermissions: ["incidents:read"],
      },
      {
        label: "Security Tools",
        href: "/tools",
        description: "Tool status, firewall, rules and AI intelligence",
        icon: Wrench,
        requiredPermissions: ["wazuh:read"],
      },
      {
        label: "Reports",
        href: "/reports",
        description: "Reports and exports",
        icon: FileBarChart2,
        requiredPermissions: ["reports:read"],
      },
      {
        label: "Settings",
        href: "/settings",
        description: "Profile, notifications and system configuration",
        icon: Settings,
      },
    ],
  },
];

export const navigationItems: NavItem[] = navigationSections.flatMap(
  (section) => section.items,
);

export function findNavigationItem(pathname: string): NavItem | undefined {
  return navigationItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}

export function canSeeNavigationItem(
  item: NavItem,
  permissions: readonly string[],
): boolean {
  if (!item.requiredPermissions?.length) {
    return true;
  }
  return item.requiredPermissions.every((permission) =>
    permissions.includes(permission),
  );
}

export { Activity };
