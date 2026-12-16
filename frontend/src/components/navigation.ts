import {
  Activity,
  AppWindow,
  Bell,
  BellRing,
  Blocks,
  ClipboardList,
  Crosshair,
  Globe,
  FileBarChart2,
  FileCode2,
  Flame,
  History,
  LayoutDashboard,
  Network,
  Radar,
  ScrollText,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
        label: "Network Monitoring",
        href: "/network",
        description: "Suricata IDS network events via Wazuh",
        icon: Network,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Web Security",
        href: "/web-security",
        description: "Nginx HTTP attack detection via Wazuh",
        icon: AppWindow,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Security Alerts",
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
        label: "Telegram Notifications",
        href: "/telegram",
        description: "Telegram channel status and test delivery",
        icon: Send,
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
        label: "AI Attack Intelligence",
        href: "/ai-recommendations",
        description: "AI-discovered patterns and rule recommendations",
        icon: Sparkles,
        requiredPermissions: ["alerts:read"],
      },
      {
        label: "Detection Rules",
        href: "/rules",
        description: "Suricata and Wazuh rule registry",
        icon: FileCode2,
        requiredPermissions: ["alerts:read"],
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
        label: "IP Whitelist",
        href: "/whitelist",
        description: "Suppression entries that never authorize actions",
        icon: ShieldCheck,
        requiredPermissions: ["whitelist:read"],
      },
      {
        label: "Reports & Analytics",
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
        label: "Security Tools",
        href: "/tools",
        description: "Wazuh, Suricata, Nginx and UFW integrations",
        icon: Blocks,
        requiredPermissions: ["wazuh:read"],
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
