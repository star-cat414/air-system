import type { Metadata } from "next";
import { FileBarChart2 } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Reports",
};

export default function ReportsPage() {
  return (
    <PlaceholderPage
      eyebrow="Governance"
      title="Reports"
      description="Operational and executive reporting for alert volume, incident outcomes, response performance and firewall activity."
      phase="Phase 5"
      icon={FileBarChart2}
      capabilities={[
        "Incident and alert trend summaries",
        "Mean time to detect and respond",
        "Firewall action audit summaries",
        "Date-range and severity filters",
        "PDF and CSV export",
        "Scheduled report generation",
      ]}
      integrationTarget="FastAPI reporting services backed by PostgreSQL. Reports must never include credentials, raw tokens or unrestricted infrastructure details."
    />
  );
}
