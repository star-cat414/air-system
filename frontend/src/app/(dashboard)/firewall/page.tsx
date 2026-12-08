import type { Metadata } from "next";
import { Flame } from "lucide-react";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = {
  title: "Firewall",
};

export default function FirewallPage() {
  return (
    <PlaceholderPage
      eyebrow="Operations"
      title="Firewall control"
      description="A constrained interface for reviewing and requesting UFW changes through the dedicated Ubuntu firewall helper."
      phase="Phase 3"
      icon={Flame}
      capabilities={[
        "Read-only UFW rule and status view",
        "Allow-listed block and unblock requests",
        "Explicit operator confirmation",
        "Bounded timeouts and result capture",
        "Complete audit record for every action",
        "Failure handling that never widens access",
      ]}
      integrationTarget="Restricted SSH helper on the Ubuntu Server VM. No arbitrary shell execution, credential exposure, or unrestricted sudo access is permitted."
    />
  );
}
