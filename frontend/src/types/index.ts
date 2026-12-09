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

export interface Role {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface CurrentUser {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  roles: Role[];
  permissions: string[];
  last_login_at: string | null;
}

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
  roles: Role[];
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: unknown;
    request_id: string;
  };
}

export type WazuhSeverity = "low" | "medium" | "high" | "critical";

export interface WazuhConnectionStatus {
  configured: boolean;
  reachable: boolean;
  latency_ms: number | null;
  version: string | null;
  detail: string | null;
  error_category: string | null;
}

export interface WazuhHealthResponse {
  status: "ok" | "degraded" | "not_configured";
  manager: WazuhConnectionStatus;
  indexer: WazuhConnectionStatus;
  alerts_index: string;
  last_sync_at: string | null;
  last_sync_status: string | null;
  timestamp: string;
}

export interface WazuhManagerInfo {
  connected: boolean;
  version: string | null;
  revision: string | null;
  hostname: string | null;
  type: string | null;
  cluster_enabled: boolean | null;
}

export interface WazuhAgent {
  id: string;
  name: string | null;
  ip: string | null;
  status: string | null;
  version: string | null;
  os_name: string | null;
  os_version: string | null;
  os_platform: string | null;
  last_keep_alive: string | null;
  groups: string[];
  node_name: string | null;
  manager: string | null;
}

export interface WazuhAgentList {
  total: number;
  limit: number;
  offset: number;
  items: WazuhAgent[];
}

export interface WazuhAlertSummary {
  alert_id: string;
  index: string | null;
  timestamp: string;
  rule_id: string;
  rule_level: number;
  rule_description: string;
  severity: WazuhSeverity;
  source_ip: string | null;
  destination_ip: string | null;
  source_port: number | null;
  destination_port: number | null;
  protocol: string | null;
  agent_id: string | null;
  agent_name: string | null;
  manager_name: string | null;
  decoder_name: string | null;
  rule_groups: string[];
}

export interface WazuhAlertDetail extends WazuhAlertSummary {
  raw_alert: Record<string, unknown>;
}

export interface WazuhAlertSearchResponse {
  total: number;
  limit: number;
  offset: number;
  items: WazuhAlertSummary[];
}

export interface WazuhSyncStats {
  status: "completed";
  fetched: number;
  created: number;
  duplicates: number;
  skipped_invalid: number;
  pages: number;
  window_start: string;
  window_end: string;
  duration_ms: number;
  completed_at: string;
}
