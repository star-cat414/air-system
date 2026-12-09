"""Read-side queries for locally stored alerts (Phase 5).

Handlers stay thin: filter validation, SQLAlchemy query construction,
severity bucketing and DTO conversion live here. Stored alerts are read from
PostgreSQL only; live Wazuh search stays in the Phase 4 integration service.
"""

from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import ColumnExpressionArgument, String, func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError
from app.integrations.wazuh.normalization import severity_for_level
from app.models.alert import Alert
from app.schemas.alert import (
    AlertListResponse,
    StoredAlertDetail,
    StoredAlertSummary,
)
from app.services.alert_ingestion.validator import validate_ip

ALLOWED_STATUSES = ("new", "acknowledged", "triaged", "closed", "false_positive")
ALLOWED_SORTS = ("alert_timestamp", "rule_level", "created_at")

_SEVERITIES = ("critical", "high", "medium", "low")


@dataclass(frozen=True)
class AlertFilters:
    start_time: datetime | None = None
    end_time: datetime | None = None
    rule_level_min: int | None = None
    rule_level_max: int | None = None
    source_ip: str | None = None
    destination_ip: str | None = None
    agent_name: str | None = None
    rule_id: str | None = None
    protocol: str | None = None
    status: str | None = None
    source_type: str | None = None
    category: str | None = None
    page: int = 1
    page_size: int = 20
    sort_by: str = "alert_timestamp"
    sort_order: Literal["asc", "desc"] = "desc"


def _validate_filters(filters: AlertFilters) -> tuple[str | None, str | None, str | None]:
    for label, value in (("start_time", filters.start_time), ("end_time", filters.end_time)):
        if value is not None and value.tzinfo is None:
            raise BusinessRuleError(f"The '{label}' filter must include a timezone.")
    if (
        filters.start_time is not None
        and filters.end_time is not None
        and filters.start_time >= filters.end_time
    ):
        raise BusinessRuleError("The 'start_time' filter must precede 'end_time'.")
    if (
        filters.rule_level_min is not None
        and filters.rule_level_max is not None
        and filters.rule_level_min > filters.rule_level_max
    ):
        raise BusinessRuleError("The minimum rule level must not exceed the maximum.")

    source_ip = destination_ip = protocol = None
    if filters.source_ip:
        source_ip = validate_ip(filters.source_ip)
        if source_ip is None:
            raise BusinessRuleError("The 'source_ip' filter is not a valid IP address.")
    if filters.destination_ip:
        destination_ip = validate_ip(filters.destination_ip)
        if destination_ip is None:
            raise BusinessRuleError("The 'destination_ip' filter is not a valid IP address.")
    if filters.protocol:
        protocol = filters.protocol.strip().lower() or None
    return source_ip, destination_ip, protocol


def _conditions(
    filters: AlertFilters,
    *,
    source_ip: str | None,
    destination_ip: str | None,
    protocol: str | None,
    include_level: bool = True,
) -> list[ColumnExpressionArgument[bool]]:
    conditions: list[ColumnExpressionArgument[bool]] = []
    if filters.start_time is not None:
        conditions.append(Alert.alert_timestamp >= filters.start_time)
    if filters.end_time is not None:
        conditions.append(Alert.alert_timestamp <= filters.end_time)
    if include_level:
        if filters.rule_level_min is not None:
            conditions.append(Alert.rule_level >= filters.rule_level_min)
        if filters.rule_level_max is not None:
            conditions.append(Alert.rule_level <= filters.rule_level_max)
    if source_ip is not None:
        conditions.append(Alert.source_ip == source_ip)
    if destination_ip is not None:
        conditions.append(Alert.destination_ip == destination_ip)
    if filters.agent_name:
        conditions.append(Alert.agent_name == filters.agent_name.strip())
    if filters.rule_id:
        conditions.append(Alert.rule_id == filters.rule_id.strip())
    if protocol is not None:
        conditions.append(func.lower(Alert.protocol) == protocol)
    if filters.status:
        conditions.append(Alert.status == filters.status)
    if filters.source_type:
        conditions.append(Alert.source_type == filters.source_type)
    if filters.category:
        category = filters.category.strip().lower()
        conditions.append(
            or_(
                Alert.source_type == category,
                func.lower(Alert.alert_category).contains(category),
                Alert.rule_groups.cast(String).ilike(f"%{category}%"),
                func.lower(Alert.rule_description).contains(category),
            )
        )
    return conditions


def _severity_counts(
    session: Session, filters: AlertFilters, normalized: tuple[str | None, str | None, str | None]
) -> dict[str, int]:
    source_ip, destination_ip, protocol = normalized
    conditions = _conditions(
        filters,
        source_ip=source_ip,
        destination_ip=destination_ip,
        protocol=protocol,
        include_level=False,
    )
    rows = session.execute(
        select(Alert.rule_level, func.count())
        .where(*conditions)
        .group_by(Alert.rule_level)
    ).all()
    counts = {severity: 0 for severity in _SEVERITIES}
    for level, count in rows:
        counts[severity_for_level(int(level))] += int(count)
    return counts


def _ip_text(value: Any) -> str | None:
    return str(value) if value is not None else None


def _summary(alert: Alert) -> StoredAlertSummary:
    return StoredAlertSummary(
        id=alert.id,
        wazuh_alert_id=alert.wazuh_alert_id,
        rule_id=alert.rule_id,
        rule_level=alert.rule_level,
        severity=severity_for_level(alert.rule_level),  # type: ignore[arg-type]
        rule_description=alert.rule_description,
        source_ip=_ip_text(alert.source_ip),
        destination_ip=_ip_text(alert.destination_ip),
        source_port=alert.source_port,
        destination_port=alert.destination_port,
        protocol=alert.protocol,
        agent_name=alert.agent_name,
        manager_name=alert.manager_name,
        decoder_name=alert.decoder_name,
        source_type=alert.source_type,
        alert_category=alert.alert_category,
        rule_groups=list(alert.rule_groups) if isinstance(alert.rule_groups, list) else [],
        http_method=alert.http_method,
        http_status_code=alert.http_status_code,
        request_path=alert.request_path,
        status=alert.status,
        alert_timestamp=alert.alert_timestamp,
        created_at=alert.created_at,
    )


def alert_to_summary(alert: Alert) -> StoredAlertSummary:
    """Public DTO conversion reused by incident alert summaries."""

    return _summary(alert)


def _sort_column(sort_by: str) -> Any:
    return {
        "alert_timestamp": Alert.alert_timestamp,
        "rule_level": Alert.rule_level,
        "created_at": Alert.created_at,
    }[sort_by]


def list_alerts(session: Session, filters: AlertFilters) -> AlertListResponse:
    normalized = _validate_filters(filters)
    source_ip, destination_ip, protocol = normalized
    conditions = _conditions(
        filters,
        source_ip=source_ip,
        destination_ip=destination_ip,
        protocol=protocol,
        include_level=True,
    )

    total = session.scalar(select(func.count()).select_from(Alert).where(*conditions)) or 0
    sort_column = _sort_column(filters.sort_by)
    ordering = sort_column.asc() if filters.sort_order == "asc" else sort_column.desc()
    offset = (filters.page - 1) * filters.page_size
    rows = session.scalars(
        select(Alert)
        .where(*conditions)
        .order_by(ordering, Alert.created_at.desc())
        .offset(offset)
        .limit(filters.page_size)
    ).all()

    return AlertListResponse(
        items=[_summary(row) for row in rows],
        total=int(total),
        page=filters.page,
        page_size=filters.page_size,
        pages=math.ceil(int(total) / filters.page_size) if total else 0,
        severity_counts=_severity_counts(session, filters, normalized),
    )


def get_alert(session: Session, alert_id: str) -> StoredAlertDetail | None:
    """Resolve a stored alert by internal UUID or by Wazuh document ID."""

    alert: Alert | None = None
    try:
        parsed = uuid.UUID(alert_id)
    except (ValueError, AttributeError, TypeError):
        parsed = None
    if parsed is not None:
        alert = session.get(Alert, parsed)
    if alert is None:
        alert = session.scalar(select(Alert).where(Alert.wazuh_alert_id == alert_id))
    if alert is None:
        return None
    summary = _summary(alert)
    return StoredAlertDetail(**summary.model_dump(), raw_alert=alert.raw_alert or {})
