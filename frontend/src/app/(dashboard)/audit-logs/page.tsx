import type { Metadata } from "next";
import { ScrollText } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default function AuditLogsPage() {
  return (
    <PlaceholderPage
      eyebrow="Governance"
      title="Audit logs"
      description="An immutable operational trail for security-relevant actions taken by analysts, services and future automated workflows."
      phase="Phase 2"
      icon={ScrollText}
      capabilities={[
        "Append-only action records",
        "Actor, request and correlation identifiers",
        "Before and after state capture",
        "Denied action and error logging",
        "Filtering by actor, action and time",
        "Tamper-evident retention strategy",
      ]}
      integrationTarget="PostgreSQL audit tables and centralized FastAPI logging. Secrets, session tokens and raw credentials must be redacted."
    />
  );
}
