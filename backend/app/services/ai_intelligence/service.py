"""AI attack-intelligence orchestration (Phase 17).

Flow: stored alerts -> pattern discovery -> deterministic/template rule
generation (optional LLM prose enrichment) -> pending_review recommendation
-> independent validation -> administrator approval -> restricted-helper
installation on the Ubuntu detection engines -> verification + audit.

Nothing here auto-installs or auto-blocks: creation of a recommendation is
the only automatic step, and every mutation requires an explicit,
permission-checked administrator action.
"""

from __future__ import annotations

import hashlib
import logging
import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import BusinessRuleError, NotFoundError
from app.core.permissions import Permission
from app.integrations.rule_helper.client import RuleHelperClient
from app.integrations.rule_helper.exceptions import RuleHelperError
from app.integrations.wazuh.normalization import severity_for_level
from app.models.ai_intelligence import (
    AiRuleRecommendation,
    AttackPattern,
    DetectionRule,
    RuleInstallationHistory,
    RuleValidationResult,
)
from app.models.alert import Alert
from app.models.system_status import SystemStatus
from app.models.user import User
from app.schemas.ai_intelligence import (
    AiOverviewRead,
    DiscoverResult,
    RecommendationDetail,
    SyncResult,
)
from app.services import notification_service
from app.services.ai_intelligence import ai_provider, generators, miner, validators
from app.services.audit_service import record_audit

logger = logging.getLogger("air.ai_intelligence.service")

SURICATA_FILE = "/var/lib/suricata/rules/local.rules"
WAZUH_FILE = "/var/ossec/etc/rules/local_rules.xml"
ENGINE_FILES = {"suricata": SURICATA_FILE, "wazuh": WAZUH_FILE}
_ID_FLOORS = {"suricata": 1_000_000, "wazuh": 100_000}
_SID_RE = re.compile(r"sid:\s*(\d+)")
_WAZUH_ID_RE = re.compile(r'<rule\s+id="(\d+)"')


def _audit(session, *, action: str, actor: User, resource_type: str, resource_id: str, details: dict) -> None:
    record_audit(
        session, action=action, resource_type=resource_type,
        resource_id=resource_id, user_id=actor.id, details=details,
    )


def _helper(settings: Settings, helper_client: Any | None):
    """Return (client, owned) — owned clients must be closed by the caller."""
    if helper_client is not None:
        return helper_client, False
    client = RuleHelperClient.from_settings(settings)
    client.connect()
    return client, True


def _host_max_ids(client: Any) -> dict[str, int]:
    try:
        status = client.status()
        return {
            "suricata": int(status.get("suricata_max_sid") or 0),
            "wazuh": int(status.get("wazuh_max_id") or 0),
        }
    except Exception:  # noqa: BLE001 - allocation falls back to DB maxima
        logger.warning("Rule helper status unavailable; using DB rule maxima.", exc_info=True)
        return {"suricata": 0, "wazuh": 0}


def _db_max_id(session: Session, engine: str) -> int:
    rows = session.scalars(
        select(DetectionRule.rule_id).where(DetectionRule.engine == engine)
    ).all()
    numeric = [int(r) for r in rows if str(r).isdigit()]
    return max(numeric, default=0)


def _allocate_start(session: Session, engine: str, host_max: dict[str, int]) -> int:
    floor = _ID_FLOORS[engine]
    return max(floor, host_max.get(engine, 0), _db_max_id(session, engine)) + 1


def _renumber_content(content: str, engine: str, start: int) -> tuple[str, str]:
    """Rewrite rule ids in content to a fresh sequential block from start."""
    if engine == "suricata":
        mapping: dict[str, int] = {}

        def repl(match: re.Match) -> str:
            old = match.group(1)
            if old not in mapping:
                mapping[old] = start + len(mapping)
            return f"sid:{mapping[old]}"

        rewritten = _SID_RE.sub(lambda m: repl(m), content)
        first = str(start)
        return rewritten, first
    match = _WAZUH_ID_RE.search(content)
    if not match:
        return content, str(start)
    rewritten = content[: match.start(1)] + str(start) + content[match.end(1):]
    return rewritten, str(start)


def _record_history(session, *, action, result, actor, recommendation_id=None,
                    detection_rule_id=None, details="", file_path=None, backup_path=None) -> None:
    session.add(RuleInstallationHistory(
        recommendation_id=recommendation_id, detection_rule_id=detection_rule_id,
        action=action, result=result, details=details[:1000],
        file_path=file_path, backup_path=backup_path, actor_id=actor.id if actor else None,
    ))


def _notify_new_recommendation(session, rec: AiRuleRecommendation, actor: User, settings: Settings) -> None:
    notification_service.notify_safely(
        session,
        settings=settings,
        event_type="ai_recommendation.created",
        category="ai_intelligence",
        severity=rec.severity,
        title=f"New {rec.target_engine} rule recommendation",
        description=f"{rec.rule_name} — awaiting review",
        dedupe_key=f"ai-rec:{rec.id}",
        related_entity_type="ai_recommendation",
        related_entity_id=str(rec.id),
        permission=Permission.SYSTEM_SETTINGS_MANAGE,
        exclude_user_ids=[actor.id],
    )


def discover(
    session: Session,
    actor: User,
    settings: Settings | None = None,
    *,
    days: int = 30,
    min_events: int | None = None,
    helper_client: Any | None = None,
) -> DiscoverResult:
    settings = settings or get_settings()
    threshold = min_events or settings.ai_discovery_min_events
    since = datetime.now(UTC).timestamp() - days * 86400
    analyzed = session.scalar(
        select(func.count(Alert.id)).where(Alert.alert_timestamp >= datetime.fromtimestamp(since, tz=UTC))
    ) or 0

    drafts = miner.discover_drafts(session, days=days, min_events=threshold)
    client, owned = _helper(settings, helper_client)
    created_patterns = 0
    created_recs = 0
    skipped = 0
    try:
        host_max = _host_max_ids(client)
        for draft in drafts:
            pattern = session.scalar(
                select(AttackPattern).where(AttackPattern.pattern_key == draft.pattern_key)
            )
            if pattern is None:
                pattern = AttackPattern(
                    pattern_key=draft.pattern_key, name=draft.name, category=draft.category,
                    detection_source=draft.detection_source, risk_level=draft.risk_level,
                    status="new", event_count=draft.event_count,
                    first_seen=draft.first_seen, last_seen=draft.last_seen,
                    evidence=draft.evidence,
                )
                session.add(pattern)
                session.flush()
                created_patterns += 1
            else:
                pattern.event_count = draft.event_count
                pattern.first_seen = draft.first_seen or pattern.first_seen
                pattern.last_seen = draft.last_seen or pattern.last_seen
                pattern.risk_level = draft.risk_level
                pattern.evidence = draft.evidence

            existing_rec = session.scalar(
                select(AiRuleRecommendation.id).where(
                    AiRuleRecommendation.pattern_id == pattern.id
                ).limit(1)
            )
            covered = session.scalar(
                select(DetectionRule.id).where(
                    DetectionRule.pattern_key == draft.pattern_key,
                    DetectionRule.enabled.is_(True),
                ).limit(1)
            )
            if existing_rec is not None or covered is not None:
                skipped += 1
                continue

            start_id = _allocate_start(session, draft.target_engine, host_max)
            generated = generators.generate(draft, proposed_id=start_id)
            # Renumber guard: ensure generated ids start exactly at start_id.
            content, first_id = _renumber_content(generated.content, draft.target_engine, start_id)

            summary = {
                "pattern_key": draft.pattern_key,
                "name": draft.name,
                "category": draft.category,
                "event_count": draft.event_count,
                "risk_level": draft.risk_level,
                "top_source_ips": draft.evidence.get("top_source_ips", []),
                "sample_paths": draft.evidence.get("sample_paths", []),
                "tokens": draft.evidence.get("tokens", {}),
            }
            enrichment, provider, model = ai_provider.enrich(settings, summary)
            if enrichment is not None:
                generated.description = enrichment.description
                generated.reason = enrichment.reason
                generated.expected_behavior = enrichment.expected_behavior
                generated.false_positive_risks = enrichment.false_positive_risks
                generated.confidence = enrichment.confidence

            rec = AiRuleRecommendation(
                pattern_id=pattern.id,
                proposed_rule_id=first_id,
                rule_name=generated.rule_name,
                target_engine=draft.target_engine,
                attack_category=draft.category,
                severity=generated.severity,
                description=generated.description,
                reason=generated.reason,
                expected_behavior=generated.expected_behavior,
                false_positive_risks=generated.false_positive_risks,
                test_cases=generated.test_cases,
                rule_content=content,
                confidence=generated.confidence,
                ai_model=model,
                ai_provider=provider,
                status="pending_review",
            )
            session.add(rec)
            session.flush()
            pattern.status = "rules_recommended"
            session.flush()
            _notify_new_recommendation(session, rec, actor, settings)
            created_recs += 1
    finally:
        if owned:
            client.close()

    status_row = session.scalar(
        select(SystemStatus).where(SystemStatus.component_name == "ai_discovery")
    )
    stats = {
        "analyzed_events": int(analyzed),
        "patterns_found": len(drafts),
        "recommendations_created": created_recs,
        "at": datetime.now(UTC).isoformat(),
    }
    if status_row is None:
        session.add(SystemStatus(component_name="ai_discovery", status="ok", details=stats))
    else:
        status_row.status = "ok"
        status_row.details = stats
        status_row.last_checked = datetime.now(UTC)
    _audit(session, action="ai.discovery.completed", actor=actor,
           resource_type="ai_intelligence", resource_id="discovery",
           details={"analyzed_events": stats["analyzed_events"],
                    "patterns_found": len(drafts),
                    "recommendations_created": created_recs})
    session.commit()
    return DiscoverResult(
        analyzed_events=int(analyzed), patterns_found=len(drafts),
        patterns_created=created_patterns, recommendations_created=created_recs,
        skipped_existing=skipped,
    )


def overview(session: Session) -> AiOverviewRead:
    def count(model, *conds) -> int:
        return int(session.scalar(select(func.count()).select_from(model).where(*conds)) or 0)

    status_row = session.scalar(
        select(SystemStatus).where(SystemStatus.component_name == "ai_discovery")
    )
    analyzed = 0
    last_at = None
    if status_row and isinstance(status_row.details, dict):
        analyzed = int(status_row.details.get("analyzed_events") or 0)
        last_at = status_row.last_checked
    return AiOverviewRead(
        patterns_analyzed=analyzed,
        patterns_total=count(AttackPattern),
        patterns_new=count(AttackPattern, AttackPattern.status == "new"),
        recommendations_total=count(AiRuleRecommendation),
        pending_review=count(AiRuleRecommendation, AiRuleRecommendation.status == "pending_review"),
        approved=count(AiRuleRecommendation, AiRuleRecommendation.status == "approved"),
        rejected=count(AiRuleRecommendation, AiRuleRecommendation.status == "rejected"),
        validation_failed=count(AiRuleRecommendation, AiRuleRecommendation.status == "validation_failed"),
        installed=count(AiRuleRecommendation, AiRuleRecommendation.status == "installed"),
        install_failed=count(AiRuleRecommendation, AiRuleRecommendation.status == "install_failed"),
        last_discovery_at=last_at,
    )


def _latest_validations(session: Session, rec_id) -> list[RuleValidationResult]:
    rows = session.scalars(
        select(RuleValidationResult)
        .where(RuleValidationResult.recommendation_id == rec_id)
        .order_by(RuleValidationResult.created_at.desc())
    ).all()
    latest: dict[str, RuleValidationResult] = {}
    for row in rows:
        latest.setdefault(row.validator, row)
    return sorted(latest.values(), key=lambda r: r.validator)


def get_recommendation_detail(session: Session, rec_id) -> RecommendationDetail:
    rec = session.get(AiRuleRecommendation, rec_id)
    if rec is None:
        raise NotFoundError("Recommendation not found.")
    pattern = session.get(AttackPattern, rec.pattern_id)
    if pattern is None:
        raise NotFoundError("Associated pattern not found.")
    return RecommendationDetail(
        **{field: getattr(rec, field) for field in AiRuleRecommendation.__table__.columns.keys()},
        pattern=pattern,
        validations=_latest_validations(session, rec.id),
    )


def validate_recommendation(session: Session, rec_id, actor: User) -> RecommendationDetail:
    rec = session.get(AiRuleRecommendation, rec_id)
    if rec is None:
        raise NotFoundError("Recommendation not found.")
    if rec.status not in {"pending_review", "validation_failed", "install_failed"}:
        raise BusinessRuleError("Only pending recommendations can be validated.")
    pattern = session.get(AttackPattern, rec.pattern_id)
    existing_ids = {
        str(r) for r in session.scalars(
            select(DetectionRule.rule_id).where(DetectionRule.engine == rec.target_engine)
        ).all()
    }
    outcomes = validators.run_all(rec.rule_content, rec.target_engine, existing_ids, pattern.evidence if pattern else {})
    for outcome in outcomes:
        session.add(RuleValidationResult(
            recommendation_id=rec.id, validator=outcome.validator,
            passed=outcome.passed, details=outcome.details,
        ))
    passed = all(o.passed for o in outcomes)
    rec.validation_passed = passed
    rec.status = "pending_review" if passed else "validation_failed"
    _audit(session, action="ai_recommendation.validated", actor=actor,
           resource_type="ai_recommendation", resource_id=str(rec.id),
           details={"passed": passed, "validators": {o.validator: o.passed for o in outcomes}})
    session.commit()
    return get_recommendation_detail(session, rec.id)


def approve_recommendation(session: Session, rec_id, actor: User) -> AiRuleRecommendation:
    rec = session.get(AiRuleRecommendation, rec_id)
    if rec is None:
        raise NotFoundError("Recommendation not found.")
    if rec.status != "pending_review" or not rec.validation_passed:
        raise BusinessRuleError("Run validation and pass it before approving this recommendation.")
    rec.status = "approved"
    rec.decided_by_id = actor.id
    rec.decided_at = datetime.now(UTC)
    _audit(session, action="ai_recommendation.approved", actor=actor,
           resource_type="ai_recommendation", resource_id=str(rec.id), details={})
    session.commit()
    return rec


def reject_recommendation(session: Session, rec_id, actor: User, reason: str | None) -> AiRuleRecommendation:
    rec = session.get(AiRuleRecommendation, rec_id)
    if rec is None:
        raise NotFoundError("Recommendation not found.")
    if rec.status not in {"pending_review", "approved", "validation_failed"}:
        raise BusinessRuleError("This recommendation can no longer be rejected.")
    rec.status = "rejected"
    rec.decided_by_id = actor.id
    rec.decided_at = datetime.now(UTC)
    rec.rejection_reason = (reason or "")[:512] or None
    _audit(session, action="ai_recommendation.rejected", actor=actor,
           resource_type="ai_recommendation", resource_id=str(rec.id),
           details={"reason": rec.rejection_reason})
    session.commit()
    return rec


def _severity_bucket(engine: str, raw: Any) -> str:
    if engine == "wazuh":
        try:
            return severity_for_level(int(raw))
        except (TypeError, ValueError):
            return "medium"
    return {"1": "high", "2": "medium", "3": "low"}.get(str(raw), "medium")


def install_recommendation(
    session: Session, rec_id, actor: User, settings: Settings | None = None,
    *, helper_client: Any | None = None,
) -> AiRuleRecommendation:
    settings = settings or get_settings()
    rec = session.get(AiRuleRecommendation, rec_id)
    if rec is None:
        raise NotFoundError("Recommendation not found.")
    if rec.status != "approved":
        raise BusinessRuleError("Only approved recommendations can be installed.")
    pattern = session.get(AttackPattern, rec.pattern_id)
    client, owned = _helper(settings, helper_client)
    try:
        host_max = _host_max_ids(client)
        content = rec.rule_content
        # Renumber when the proposed id block collides with DB or host state.
        db_ids = {
            str(r) for r in session.scalars(
                select(DetectionRule.rule_id).where(DetectionRule.engine == rec.target_engine)
            ).all()
        }
        ids_in_content = [m.group(1) for m in (_SID_RE.finditer(content) if rec.target_engine == "suricata" else _WAZUH_ID_RE.finditer(content))]
        host_ceiling = host_max.get(rec.target_engine, 0)
        needs_renumber = any(i in db_ids or int(i) <= host_ceiling for i in ids_in_content)
        if needs_renumber:
            start = max(_ID_FLOORS[rec.target_engine], host_ceiling, _db_max_id(session, rec.target_engine)) + 1
            content, first_id = _renumber_content(content, rec.target_engine, start)
            rec.proposed_rule_id = first_id
            rec.rule_content = content
        result = client.install(engine=rec.target_engine, rule_id=rec.proposed_rule_id, content=content)
    except RuleHelperError as exc:
        rec.status = "install_failed"
        _record_history(session, action="install", result="failed", actor=actor,
                        recommendation_id=rec.id, details=exc.message,
                        file_path=ENGINE_FILES[rec.target_engine])
        _audit(session, action="ai_recommendation.install_failed", actor=actor,
               resource_type="ai_recommendation", resource_id=str(rec.id),
               details={"error": exc.message})
        session.commit()
        raise BusinessRuleError(f"Rule installation failed: {exc.message}") from None
    finally:
        if owned:
            client.close()

    backup_path = str(result.get("backup_path") or "") or None
    lines = [ln for ln in content.splitlines() if ln.strip() and not ln.strip().startswith("#")]
    created_rules: list[DetectionRule] = []
    if rec.target_engine == "suricata":
        for line in lines:
            sid_m = _SID_RE.search(line)
            if not sid_m:
                continue
            rule = _upsert_rule(session, engine="suricata", rule_id=sid_m.group(1),
                                name=rec.rule_name, category=rec.attack_category,
                                severity=rec.severity, source="ai_generated",
                                file_path=SURICATA_FILE, content=line.strip(),
                                actor=actor, pattern_key=pattern.pattern_key if pattern else None)
            created_rules.append(rule)
    else:
        rule = _upsert_rule(session, engine="wazuh", rule_id=rec.proposed_rule_id,
                            name=rec.rule_name, category=rec.attack_category,
                            severity=rec.severity, source="ai_generated",
                            file_path=WAZUH_FILE, content=content.strip(),
                            actor=actor, pattern_key=pattern.pattern_key if pattern else None)
        created_rules.append(rule)

    _record_history(session, action="install", result="success", actor=actor,
                    recommendation_id=rec.id,
                    detection_rule_id=created_rules[0].id if created_rules else None,
                    details="Rule installed and engine reloaded successfully.",
                    file_path=ENGINE_FILES[rec.target_engine], backup_path=backup_path)
    rec.status = "installed"
    rec.detection_rule_id = created_rules[0].id if created_rules else None
    if pattern is not None:
        pattern.status = "installed"
    _audit(session, action="ai_recommendation.installed", actor=actor,
           resource_type="ai_recommendation", resource_id=str(rec.id),
           details={"engine": rec.target_engine, "rule_id": rec.proposed_rule_id,
                    "backup_path": backup_path})
    session.commit()
    return rec


def _upsert_rule(session, *, engine, rule_id, name, category, severity, source,
                 file_path, content, actor, pattern_key=None) -> DetectionRule:
    digest = hashlib.sha256(content.encode("utf-8")).hexdigest()
    existing = session.scalar(
        select(DetectionRule).where(DetectionRule.engine == engine, DetectionRule.rule_id == rule_id)
    )
    if existing is not None:
        existing.previous_content = existing.content
        existing.content = content
        existing.content_hash = digest
        existing.name = name
        existing.category = category
        existing.severity = severity
        existing.source = source
        existing.file_path = file_path
        existing.enabled = True
        existing.version = int(existing.version or 1) + 1
        existing.installed_by_id = actor.id if actor else existing.installed_by_id
        if pattern_key:
            existing.pattern_key = pattern_key
        session.flush()
        return existing
    rule = DetectionRule(
        engine=engine, rule_id=rule_id, name=name, category=category,
        severity=severity, source=source, file_path=file_path, content=content,
        content_hash=digest, enabled=True, version=1, pattern_key=pattern_key,
        installed_by_id=actor.id if actor else None,
    )
    session.add(rule)
    session.flush()
    return rule


def rollback_rule(session: Session, rule_db_id, actor: User, settings: Settings | None = None,
                  *, helper_client: Any | None = None) -> DetectionRule:
    settings = settings or get_settings()
    rule = session.get(DetectionRule, rule_db_id)
    if rule is None:
        raise NotFoundError("Detection rule not found.")
    if rule.source != "ai_generated":
        raise BusinessRuleError("Only AI-generated rules can be rolled back.")
    # Multi-line Suricata recommendations install one DB row per sid sharing a
    # pattern_key; rolling back any one of them removes the whole group.
    targets: list[DetectionRule] = [rule]
    if rule.engine == "suricata" and rule.pattern_key:
        siblings = session.scalars(
            select(DetectionRule).where(
                DetectionRule.engine == "suricata",
                DetectionRule.source == "ai_generated",
                DetectionRule.pattern_key == rule.pattern_key,
                DetectionRule.content != "",
            )
        ).all()
        seen = {rule.id}
        for sibling in siblings:
            if sibling.id not in seen:
                targets.append(sibling)
                seen.add(sibling.id)
    client, owned = _helper(settings, helper_client)
    failures: list[str] = []
    try:
        for target in targets:
            try:
                result = client.rollback(engine=target.engine, rule_id=target.rule_id,
                                         previous_content=target.previous_content)
            except RuleHelperError as exc:
                failures.append(f"{target.rule_id}: {exc.message}")
                _record_history(session, action="rollback", result="failed", actor=actor,
                                detection_rule_id=target.id, details=exc.message,
                                file_path=target.file_path)
                continue
            previous = target.previous_content
            target.content = previous or ""
            target.content_hash = hashlib.sha256(target.content.encode("utf-8")).hexdigest() if previous else ""
            target.enabled = previous is not None
            target.previous_content = None
            target.version = int(target.version or 1) + 1
            _record_history(session, action="rollback", result="success", actor=actor,
                            detection_rule_id=target.id,
                            details="Rolled back to previous content." if previous else "AI rule removed.",
                            file_path=target.file_path,
                            backup_path=str(result.get("backup_path") or "") or None)
    finally:
        if owned:
            client.close()
    _audit(session, action="ai_rule.rolled_back", actor=actor,
           resource_type="detection_rule", resource_id=str(rule.id),
           details={"engine": rule.engine, "rule_id": rule.rule_id,
                    "group_size": len(targets), "failures": failures})
    session.commit()
    if failures:
        raise BusinessRuleError(f"Rollback partially failed ({len(failures)}/{len(targets)}): {failures[0]}")
    return rule


def set_rule_enabled(session: Session, rule_db_id, actor: User, enabled: bool,
                     settings: Settings | None = None, *, helper_client: Any | None = None) -> DetectionRule:
    settings = settings or get_settings()
    rule = session.get(DetectionRule, rule_db_id)
    if rule is None:
        raise NotFoundError("Detection rule not found.")
    if rule.source != "ai_generated":
        raise BusinessRuleError("Only AI-generated rules can be enabled or disabled here.")
    client, owned = _helper(settings, helper_client)
    try:
        client.set_enabled(engine=rule.engine, rule_id=rule.rule_id, enabled=enabled)
    except RuleHelperError as exc:
        _record_history(session, action="enable" if enabled else "disable", result="failed",
                        actor=actor, detection_rule_id=rule.id, details=exc.message,
                        file_path=rule.file_path)
        session.commit()
        raise BusinessRuleError(f"Enable/disable failed: {exc.message}") from None
    finally:
        if owned:
            client.close()
    rule.enabled = enabled
    _record_history(session, action="enable" if enabled else "disable", result="success",
                    actor=actor, detection_rule_id=rule.id,
                    details=f"Rule {'enabled' if enabled else 'disabled'}.", file_path=rule.file_path)
    _audit(session, action="ai_rule.enabled_changed", actor=actor,
           resource_type="detection_rule", resource_id=str(rule.id), details={"enabled": enabled})
    session.commit()
    return rule


def sync_existing_rules(session: Session, actor: User, settings: Settings | None = None,
                        *, helper_client: Any | None = None) -> SyncResult:
    settings = settings or get_settings()
    client, owned = _helper(settings, helper_client)
    counts = {"suricata": 0, "wazuh": 0}
    skipped = 0
    try:
        for engine in ("suricata", "wazuh"):
            try:
                listed = client.list_rules(engine)
            except RuleHelperError as exc:
                _record_history(session, action="sync", result="failed", actor=actor,
                                details=f"{engine}: {exc.message}", file_path=ENGINE_FILES[engine])
                session.commit()
                raise BusinessRuleError(f"Rule sync failed for {engine}: {exc.message}") from None
            for item in listed:
                rule_id = str(item.get("rule_id") or "")
                if not rule_id:
                    continue
                content = str(item.get("content") or "")
                existing = session.scalar(
                    select(DetectionRule).where(
                        DetectionRule.engine == engine, DetectionRule.rule_id == rule_id
                    )
                )
                if existing is not None and existing.source == "ai_generated":
                    skipped += 1
                    continue
                digest = hashlib.sha256(content.encode("utf-8")).hexdigest()
                severity = _severity_bucket(engine, item.get("severity"))
                name = str(item.get("name") or "")[:255]
                if existing is None:
                    session.add(DetectionRule(
                        engine=engine, rule_id=rule_id, name=name, category="other",
                        severity=severity, source="existing",
                        file_path=ENGINE_FILES[engine], content=content,
                        content_hash=digest, enabled=True, version=1,
                    ))
                else:
                    existing.name = name or existing.name
                    existing.severity = severity
                    existing.content = content
                    existing.content_hash = digest
                    existing.file_path = ENGINE_FILES[engine]
                counts[engine] += 1
            _record_history(session, action="sync", result="success", actor=actor,
                            details=f"Synced {counts[engine]} {engine} rules from host.",
                            file_path=ENGINE_FILES[engine])
    finally:
        if owned:
            client.close()
    _audit(session, action="ai_rules.synced", actor=actor,
           resource_type="detection_rules", resource_id="host",
           details={"suricata": counts["suricata"], "wazuh": counts["wazuh"], "skipped_ai": skipped})
    session.commit()
    return SyncResult(suricata_existing=counts["suricata"], wazuh_existing=counts["wazuh"],
                      skipped_ai_managed=skipped)
