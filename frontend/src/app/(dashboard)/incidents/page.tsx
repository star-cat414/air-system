import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Incidents",
};

export default function IncidentsPage() {
  return (
    <PlaceholderPage
      eyebrow="Operations"
      title="Incident response"
      description="A structured workspace for investigating security events, recording evidence and coordinating a controlled response."
      phase="Phase 2"
      icon={ShieldAlert}
      capabilities={[
        "Incident creation and severity classification",
        "Timeline, notes and evidence attachment",
        "Analyst ownership and escalation states",
        "Response playbook selection",
        "Containment and recovery tracking",
        "Post-incident review and export",
      ]}
      integrationTarget="PostgreSQL persistence and FastAPI services. Automated containment remains disabled until a later phase and explicit approval workflow."
    />
  );
}
