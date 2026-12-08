import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Policies",
};

export default function PoliciesPage() {
  return (
    <PlaceholderPage
      eyebrow="Governance"
      title="Response policies"
      description="Versioned rules that define when an alert becomes an incident and which response actions may be proposed."
      phase="Phase 4"
      icon={ClipboardList}
      capabilities={[
        "Policy authoring with validation",
        "Severity and condition matching",
        "Approval requirements by action class",
        "Dry-run and simulated evaluation",
        "Version history and change control",
        "Safe rollback of policy revisions",
      ]}
      integrationTarget="FastAPI policy evaluation services and PostgreSQL storage. Automated actions will require an explicit safety and audit design before enablement."
    />
  );
}
