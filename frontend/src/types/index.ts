export type ComponentStatus = "ok" | "unavailable";

export interface ComponentHealth {
  status: ComponentStatus;
  latency_ms: number | null;
  detail: string | null;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptime_seconds: number;
  components: {
    api: ComponentHealth;
    database: ComponentHealth;
    [key: string]: ComponentHealth;
  };
}

export interface NavigationItem {
  label: string;
  href: string;
  description: string;
}
