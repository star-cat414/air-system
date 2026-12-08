import type { Metadata } from "next";
import { BellRing } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Alerts",
};

export default function AlertsPage() {
  return (
    <PlaceholderPage
      eyebrow="Operations"
      title="Alert queue"
      description="Normalized security alerts from Wazuh, Suricata and Nginx will be triaged here through the FastAPI control plane."
      phase="Phase 2"
      icon={BellRing}
      capabilities={[
        "Paginated alert stream with severity filters",
        "Correlation across Wazuh and Suricata signals",
        "Source and destination enrichment",
        "Triage state and analyst assignment",
        "Links from alerts to incident records",
        "Auditable suppression and acknowledgement",
      ]}
      integrationTarget="Wazuh Manager API and Wazuh Indexer API. Credentials remain in the backend and are never sent to the Next.js client."
    />
  );
}
