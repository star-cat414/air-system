import "server-only";

import { fetchAsCurrentUser } from "@/lib/auth";

const READ_TIMEOUT_MS = 20_000;

export interface AiOverview {
  patterns_analyzed: number;
  patterns_total: number;
  patterns_new: number;
  recommendations_total: number;
  pending_review: number;
  approved: number;
  rejected: number;
  validation_failed: number;
  installed: number;
  install_failed: number;
  last_discovery_at: string | null;
}

export interface AttackPattern {
  id: string;
  pattern_key: string;
  name: string;
  category: string;
  detection_source: string;
  risk_level: string;
  status: string;
  event_count: number;
  first_seen: string | null;
  last_seen: string | null;
  evidence: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface RuleValidation {
  id: string;
  recommendation_id: string;
  validator: string;
  passed: boolean;
  details: string;
  created_at: string;
}

export interface AiRecommendation {
  id: string;
  pattern_id: string;
  proposed_rule_id: string;
  rule_name: string;
  target_engine: string;
  attack_category: string;
  severity: string;
  description: string;
  reason: string;
  expected_behavior: string;
  false_positive_risks: string;
  test_cases: Array<Record<string, unknown>>;
  rule_content: string;
  confidence: number | null;
  ai_model: string;
  ai_provider: string;
  status: string;
  validation_passed: boolean;
  decided_by_id: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
  detection_rule_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecommendationDetail extends AiRecommendation {
  pattern: AttackPattern;
  validations: RuleValidation[];
}

export interface DetectionRule {
  id: string;
  engine: string;
  rule_id: string;
  name: string;
  category: string;
  severity: string;
  source: string;
  file_path: string;
  content: string;
  previous_content: string | null;
  content_hash: string;
  enabled: boolean;
  version: number;
  pattern_key: string | null;
  installed_by_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface RuleHistory {
  id: string;
  recommendation_id: string | null;
  detection_rule_id: string | null;
  action: string;
  result: string;
  details: string;
  file_path: string | null;
  backup_path: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface DetectionRuleDetail extends DetectionRule {
  history: RuleHistory[];
}

interface ListResponse<T> {
  items: T[];
  total: number;
  page?: number;
  page_size?: number;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

async function read<T>(path: string, timeoutMs = READ_TIMEOUT_MS): Promise<T | null> {
  try {
    return await fetchAsCurrentUser<T>(path, undefined, timeoutMs);
  } catch {
    return null;
  }
}

export async function getAiOverview(): Promise<AiOverview | null> {
  return read<AiOverview>("/api/ai/overview");
}

export async function listPatterns(params: {
  status?: string;
  category?: string;
  page?: number;
  page_size?: number;
} = {}): Promise<ListResponse<AttackPattern> | null> {
  return read<ListResponse<AttackPattern>>(`/api/ai/patterns${query(params)}`);
}

export async function listRecommendations(params: {
  status?: string;
  engine?: string;
  page?: number;
  page_size?: number;
} = {}): Promise<ListResponse<AiRecommendation> | null> {
  return read<ListResponse<AiRecommendation>>(`/api/ai/recommendations${query(params)}`);
}

export async function getRecommendation(id: string): Promise<RecommendationDetail | null> {
  return read<RecommendationDetail>(`/api/ai/recommendations/${encodeURIComponent(id)}`);
}

export async function listDetectionRules(params: {
  engine?: string;
  source?: string;
  page?: number;
  page_size?: number;
} = {}): Promise<ListResponse<DetectionRule> | null> {
  return read<ListResponse<DetectionRule>>(`/api/rules${query(params)}`);
}

export async function getDetectionRule(id: string): Promise<DetectionRuleDetail | null> {
  return read<DetectionRuleDetail>(`/api/rules/${encodeURIComponent(id)}`);
}
