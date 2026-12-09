import {
  Activity,
  Bell,
  BellRing,
  ClipboardList,
  Crosshair,
  Globe,
  FileBarChart2,
  Flame,
  History,
  LayoutDashboard,
  Radar,
  ScrollText,
  Settings,
  ShieldAlert,
  UsersRound,
  Zap,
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

export const navigationSections: NavSection[] = [
  {
    label: "Operations",
    items: [
      {
        label: "Overview",
        href: "/overview",
        description: "SOC posture and platform readiness",
        icon: LayoutDashboard,
      },
      {
        label: "Alerts",
        href: "/alerts",
        description: "Wazuh and Suricata alert queue",
        icon: BellRing,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Wazuh",
        href: "/wazuh",
        description: "Manager, Indexer and live telemetry",
        icon: Radar,
        requiredPermissions: ["wazuh:read"],
      },
      {
        label: "Incidents",
        href: "/incidents",
        description: "Investigation and response workflow",
        icon: ShieldAlert,
        requiredPermissions: ["incidents:read"],
      },
      {
        label: "Notifications",
        href: "/notifications",
        description: "Security and system notification center",
        icon: Bell,
      },
      {
        label: "IP Investigation",
        href: "/ip-investigation",
        description: "Observed telemetry for an address",
        icon: Crosshair,
        requiredPermissions: ["incidents:read"],
      },
      {
        label: "Threat Intelligence",
        href: "/threat-intel",
        description: "Local and manual indicators",
        icon: Globe,
        requiredPermissions: ["incidents:read"],
      },
      {
        label: "Firewall",
        href: "/firewall",
        description: "Restricted UFW control plane",
        icon: Flame,
        requiredPermissions: ["firewall:read"],
      },
      {
        label: "Response Center",
        href: "/response",
        description: "Automated response modes and approvals",
        icon: Zap,
        requiredPermissions: ["firewall:read"],
      },
      {
        label: "Response History",
        href: "/response-history",
        description: "Every response decision and execution",
        icon: History,
        requiredPermissions: ["firewall:read"],
      },
    ],
  },
  {
    label: "Governance",
    items: [
      {
        label: "Response Policies",
        href: "/policies",
        description: "Response and escalation rules",
        icon: ClipboardList,
        requiredPermissions: ["policies:read"],
      },
      {
        label: "Reports",
        href: "/reports",
        description: "Operational and executive reporting",
        icon: FileBarChart2,
        requiredPermissions: ["reports:read"],
      },
      {
        label: "Audit Logs",
        href: "/audit-logs",
        description: "Immutable action history",
        icon: ScrollText,
        requiredPermissions: ["audit:read"],
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        label: "Users",
        href: "/users",
        description: "Accounts, roles and access status",
        icon: UsersRound,
        requiredPermissions: ["users:read"],
      },
      {
        label: "System Health",
        href: "/system-health",
        description: "API, database and integrations",
        icon: Activity,
        requiredPermissions: ["system:health"],
      },
      {
        label: "Settings",
        href: "/settings",
        description: "Profile, theme and preferences",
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
