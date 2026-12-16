"""AI attack-intelligence request/response contracts (Phase 17)."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from app.schemas.base import InputModel, ORMModel


class PatternRead(ORMModel):
    id: UUID
    pattern_key: str
    name: str
    category: str
    detection_source: str
    risk_level: str
    status: str
    event_count: int
    first_seen: datetime | None = None
    last_seen: datetime | None = None
    evidence: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime


class ValidationRead(ORMModel):
    id: UUID
    recommendation_id: UUID
    validator: str
    passed: bool
    details: str
    created_at: datetime


class RecommendationRead(ORMModel):
    id: UUID
    pattern_id: UUID
    proposed_rule_id: str
    rule_name: str
    target_engine: str
    attack_category: str
    severity: str
    description: str
    reason: str
    expected_behavior: str
    false_positive_risks: str
    test_cases: list[Any] = Field(default_factory=list)
    rule_content: str
    confidence: float | None = None
    ai_model: str
    ai_provider: str
    status: str
    validation_passed: bool
    decided_by_id: UUID | None = None
    decided_at: datetime | None = None
    rejection_reason: str | None = None
    detection_rule_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class RecommendationDetail(RecommendationRead):
    pattern: PatternRead
    validations: list[ValidationRead] = Field(default_factory=list)


class DetectionRuleRead(ORMModel):
    id: UUID
    engine: str
    rule_id: str
    name: str
    category: str
    severity: str
    source: str
    file_path: str
    content: str
    previous_content: str | None = None
    content_hash: str
    enabled: bool
    version: int
    pattern_key: str | None = None
    installed_by_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class HistoryRead(ORMModel):
    id: UUID
    recommendation_id: UUID | None = None
    detection_rule_id: UUID | None = None
    action: str
    result: str
    details: str
    file_path: str | None = None
    backup_path: str | None = None
    actor_id: UUID | None = None
    created_at: datetime


class AiOverviewRead(ORMModel):
    patterns_analyzed: int
    patterns_total: int
    patterns_new: int
    recommendations_total: int
    pending_review: int
    approved: int
    rejected: int
    validation_failed: int
    installed: int
    install_failed: int
    last_discovery_at: datetime | None = None


class DiscoverRequest(InputModel):
    days: int = Field(default=30, ge=1, le=90)
    min_events: int | None = Field(default=None, ge=2, le=1000)


class DiscoverResult(ORMModel):
    analyzed_events: int
    patterns_found: int
    patterns_created: int
    recommendations_created: int
    skipped_existing: int


class RejectRequest(InputModel):
    reason: str | None = Field(default=None, max_length=512)


class RuleListResponse(ORMModel):
    items: list[DetectionRuleRead]
    total: int = Field(ge=0)


class SyncResult(ORMModel):
    suricata_existing: int
    wazuh_existing: int
    skipped_ai_managed: int


class PatternListResponse(ORMModel):
    items: list[PatternRead]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1)


class RecommendationListResponse(ORMModel):
    items: list[RecommendationRead]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1)


class DetectionRuleDetail(DetectionRuleRead):
    history: list[HistoryRead] = Field(default_factory=list)


class HistoryListResponse(ORMModel):
    items: list[HistoryRead]
    total: int = Field(ge=0)
