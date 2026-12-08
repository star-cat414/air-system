import type { Metadata } from "next";
import { Settings } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <PlaceholderPage
      eyebrow="Platform"
      title="Settings"
      description="Platform-level configuration for integrations, retention, analysts and security controls."
      phase="Phase 2+"
      icon={Settings}
      capabilities={[
        "Integration connection profiles",
        "Secret references without secret display",
        "Retention and data lifecycle settings",
        "Role and permission management",
        "Notification channel configuration",
        "Configuration change auditing",
      ]}
      integrationTarget="FastAPI settings services and PostgreSQL. Infrastructure credentials are write-only from the UI and remain encrypted at rest server-side."
    />
  );
}
