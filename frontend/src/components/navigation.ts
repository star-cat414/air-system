import {
  Activity,
  BellRing,
  ClipboardList,
  FileBarChart2,
  Flame,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";

import type { NavigationItem } from "@/types";

export interface NavItem extends NavigationItem {
  icon: LucideIcon;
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
      },
      {
        label: "Incidents",
        href: "/incidents",
        description: "Investigation and response workflow",
        icon: ShieldAlert,
      },
      {
        label: "Firewall",
        href: "/firewall",
        description: "Restricted UFW control plane",
        icon: Flame,
      },
    ],
  },
  {
    label: "Governance",
    items: [
      {
        label: "Policies",
        href: "/policies",
        description: "Response and escalation rules",
        icon: ClipboardList,
      },
      {
        label: "Reports",
        href: "/reports",
        description: "Operational and executive reporting",
        icon: FileBarChart2,
      },
      {
        label: "Audit Logs",
        href: "/audit-logs",
        description: "Immutable action history",
        icon: ScrollText,
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        label: "System Health",
        href: "/system-health",
        description: "API, database and integrations",
        icon: Activity,
      },
      {
        label: "Settings",
        href: "/settings",
        description: "Platform configuration",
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
