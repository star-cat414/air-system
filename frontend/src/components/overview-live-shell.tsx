"use client";

import { useState, type ReactNode } from "react";

import { InfrastructureStatus, buildInfrastructureServices } from "@/components/infrastructure-status";
import { OverviewHeader } from "@/components/overview-header";
import { RecentSecurityEvents } from "@/components/recent-security-events";
import { ResponseTimeSection } from "@/components/response-time-section";
import { useRealtimeEvents, type RealtimeMessage } from "@/lib/realtime-client";
import type { LatencyOverviewData, LiveSnapshot } from "@/services/network";
import type { FirewallHealth, HealthResponse, StoredAlertSummary, WazuhHealthResponse } from "@/types";

function messageKey(message: RealtimeMessage): string {
  if (message.type === "security_event") {
    return `alert:${String((message as { id?: string }).id ?? "")}`;
  }
  if (message.type === "latency_measurement") {
    return `latency:${String((message as { target_key?: string }).target_key ?? "")}:${String((message as { measured_at?: string }).measured_at ?? "")}`;
  }
  return `${String(message.type)}:${Date.now()}`;
}

export function OverviewLiveShell({
  lastUpdated,
  ranges,
  rangeHours,
  latency,
  recentAlerts,
  health,
  wazuh,
  firewall,
  live,
  stats,
  analytics,
}: {
  lastUpdated: string;
  ranges: readonly { hours: number; label: string }[];
  rangeHours: number;
  latency: LatencyOverviewData | null;
  recentAlerts: StoredAlertSummary[];
  health: HealthResponse | null;
  wazuh: WazuhHealthResponse | null;
  firewall: FirewallHealth | null;
  live: LiveSnapshot | null;
  stats: ReactNode;
  analytics: ReactNode;
}) {
  const [liveEvents, setLiveEvents] = useState<RealtimeMessage[]>([]);

  const websocketState = useRealtimeEvents((message) => {
    if (message.type === "security_event" || message.type === "latency_measurement") {
      setLiveEvents((prev) => {
        const key = messageKey(message);
        const filtered = prev.filter((item) => messageKey(item) !== key);
        return [message, ...filtered].slice(0, 100);
      });
    }
  });

  const liveLabel = websocketState === "live" ? "Live" : websocketState === "connecting" ? "Connecting" : "Offline";

  return (
    <>
      <OverviewHeader
        rangeHours={rangeHours}
        ranges={ranges}
        lastUpdated={lastUpdated}
        liveLabel={liveLabel}
      />
      {stats}
      <ResponseTimeSection overview={latency} liveEvents={liveEvents} />
      {analytics}
      <div className="mt-5">
        <RecentSecurityEvents initial={recentAlerts} liveEvents={liveEvents} />
      </div>
      <div className="mt-5">
        <InfrastructureStatus
          services={buildInfrastructureServices({
            health,
            wazuh,
            firewall,
            live,
            websocketState,
          })}
        />
      </div>
    </>
  );
}
