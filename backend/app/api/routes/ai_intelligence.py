"""AI attack-intelligence API routes (Phase 17).

Reads require ``alerts:read``; every mutation (discovery, validation,
approval, installation, rollback, enable/disable, host sync) requires
``system:settings`` — in this single-administrator deployment that means
only the administrator. The AI never installs anything by itself: install
requires a prior explicit approval and a passed validation.
"""

from __future__ import annotations

import uuid
from collections.abc import Iterator

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permissions
from app.core.config import Settings, get_settings
from app.core.exceptions import NotFoundError
from app.core.permissions import Permission
from app.db.session import get_db
from app.integrations.rule_helper.client import RuleHelperClient
from app.models.ai_intelligence import (
    AiRuleRecommendation,
    AttackPattern,
    DetectionRule,
    RuleInstallationHistory,
)
from app.models.user import User
from app.schemas.ai_intelligence import (
    AiOverviewRead,
    DetectionRuleDetail,
    DetectionRuleRead,
    DiscoverRequest,
    DiscoverResult,
    HistoryListResponse,
    PatternListResponse,
    RecommendationDetail,
    RecommendationListResponse,
    RecommendationRead,
    RejectRequest,
    SyncResult,
)
from app.services.ai_intelligence import service as ai_service

ai_router = APIRouter(prefix="/ai", tags=["ai-intelligence"])
rules_router = APIRouter(prefix="/rules", tags=["detection-rules"])


def get_rule_helper_client() -> Iterator[RuleHelperClient]:
    client = RuleHelperClient.from_settings(get_settings())
    try:
        client.connect()
        yield client
    finally:
        client.close()


# --------------------------------------------------------------------------- #
# AI intelligence
# --------------------------------------------------------------------------- #


@ai_router.get("/overview", response_model=AiOverviewRead, summary="AI intelligence counters")
def ai_overview(
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> AiOverviewRead:
    return ai_service.overview(session)


@ai_router.post("/discover", response_model=DiscoverResult, summary="Run attack-pattern discovery")
def ai_discover(
    payload: DiscoverRequest,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> DiscoverResult:
    return ai_service.discover(
        session, user, days=payload.days, min_events=payload.min_events,
        helper_client=client,
    )


@ai_router.get("/patterns", response_model=PatternListResponse, summary="List discovered attack patterns")
def list_patterns(
    status: str | None = Query(default=None, max_length=32),
    category: str | None = Query(default=None, max_length=64),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> PatternListResponse:
    query = select(AttackPattern)
    if status:
        query = query.where(AttackPattern.status == status)
    if category:
        query = query.where(AttackPattern.category == category)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(AttackPattern.last_seen.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PatternListResponse(items=list(rows), total=int(total), page=page, page_size=page_size)


@ai_router.get("/recommendations", response_model=RecommendationListResponse, summary="List AI rule recommendations")
def list_recommendations(
    status: str | None = Query(default=None, max_length=32),
    engine: str | None = Query(default=None, max_length=32),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> RecommendationListResponse:
    query = select(AiRuleRecommendation)
    if status:
        query = query.where(AiRuleRecommendation.status == status)
    if engine:
        query = query.where(AiRuleRecommendation.target_engine == engine)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(AiRuleRecommendation.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return RecommendationListResponse(items=list(rows), total=int(total), page=page, page_size=page_size)


@ai_router.get("/recommendations/{rec_id}", response_model=RecommendationDetail, summary="Get a recommendation with validation results")
def recommendation_detail(
    rec_id: uuid.UUID,
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> RecommendationDetail:
    return ai_service.get_recommendation_detail(session, rec_id)


@ai_router.post("/recommendations/{rec_id}/validate", response_model=RecommendationDetail, summary="Validate a recommendation (syntax, safety, functional)")
def validate_recommendation(
    rec_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
) -> RecommendationDetail:
    return ai_service.validate_recommendation(session, rec_id, user)


@ai_router.post("/recommendations/{rec_id}/approve", response_model=RecommendationRead, summary="Approve a validated recommendation")
def approve_recommendation(
    rec_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
) -> AiRuleRecommendation:
    return ai_service.approve_recommendation(session, rec_id, user)


@ai_router.post("/recommendations/{rec_id}/reject", response_model=RecommendationRead, summary="Reject a recommendation")
def reject_recommendation(
    rec_id: uuid.UUID,
    payload: RejectRequest,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
) -> AiRuleRecommendation:
    return ai_service.reject_recommendation(session, rec_id, user, payload.reason)


@ai_router.post("/recommendations/{rec_id}/install", response_model=RecommendationRead, summary="Install an approved recommendation on the detection engine")
def install_recommendation(
    rec_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> AiRuleRecommendation:
    return ai_service.install_recommendation(session, rec_id, user, helper_client=client)


# --------------------------------------------------------------------------- #
# Detection rules registry
# --------------------------------------------------------------------------- #


@rules_router.get("", summary="List registered detection rules")
def list_rules(
    engine: str | None = Query(default=None, max_length=32),
    source: str | None = Query(default=None, max_length=32),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> dict:
    query = select(DetectionRule)
    if engine:
        query = query.where(DetectionRule.engine == engine)
    if source:
        query = query.where(DetectionRule.source == source)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(DetectionRule.engine, DetectionRule.rule_id)
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "items": [DetectionRuleRead.model_validate(r) for r in rows],
        "total": int(total), "page": page, "page_size": page_size,
    }


@rules_router.post("/sync-from-host", response_model=SyncResult, summary="Sync existing rules from Ubuntu engines")
def sync_rules(
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> SyncResult:
    return ai_service.sync_existing_rules(session, user, helper_client=client)


@rules_router.get("/{rule_db_id}", response_model=DetectionRuleDetail, summary="Get a detection rule with history")
def rule_detail(
    rule_db_id: uuid.UUID,
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> DetectionRuleDetail:
    rule = session.get(DetectionRule, rule_db_id)
    if rule is None:
        raise NotFoundError("Detection rule not found.")
    history = session.scalars(
        select(RuleInstallationHistory)
        .where(RuleInstallationHistory.detection_rule_id == rule.id)
        .order_by(RuleInstallationHistory.created_at.desc()).limit(50)
    ).all()
    return DetectionRuleDetail(**DetectionRuleRead.model_validate(rule).model_dump(), history=list(history))


@rules_router.post("/{rule_db_id}/enable", response_model=DetectionRuleRead, summary="Enable an AI-managed rule")
def enable_rule(
    rule_db_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> DetectionRule:
    return ai_service.set_rule_enabled(session, rule_db_id, user, True, helper_client=client)


@rules_router.post("/{rule_db_id}/disable", response_model=DetectionRuleRead, summary="Disable an AI-managed rule")
def disable_rule(
    rule_db_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> DetectionRule:
    return ai_service.set_rule_enabled(session, rule_db_id, user, False, helper_client=client)


@rules_router.post("/{rule_db_id}/rollback", response_model=DetectionRuleRead, summary="Roll back an AI-installed rule")
def rollback_rule(
    rule_db_id: uuid.UUID,
    session: Session = Depends(get_db),
    user: User = Depends(require_permissions(Permission.SYSTEM_SETTINGS_MANAGE)),
    client: RuleHelperClient = Depends(get_rule_helper_client),
) -> DetectionRule:
    return ai_service.rollback_rule(session, rule_db_id, user, helper_client=client)
