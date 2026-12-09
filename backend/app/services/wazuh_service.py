"""Wazuh integration business logic.

The service keeps FastAPI handlers thin, owns the read-only alert synchronization
transaction, and converts upstream failures into safe categorized API errors.
"""

from __future__ import annotations

import logging
import threading
import time
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import ConflictError
from app.integrations.wazuh.exceptions import (
    WazuhError,
    WazuhErrorCategory,
    invalid_request,
    invalid_response,
    not_configured,
)
from app.integrations.wazuh.indexer import (
    WazuhIndexerClient,
    default_window,
    normalize_time_window,
)
from app.integrations.wazuh.manager import WazuhManagerClient
from app.integrations.wazuh.normalization import (
    InvalidWazuhAlert,
    NormalizedAlert,
    alert_to_dto,
    normalize_wazuh_alert,
)
from app.models.alert import Alert
from app.schemas.wazuh import (
    WazuhAgent,
    WazuhAgentList,
    WazuhAlertDetail,
    WazuhAlertSearchResponse,
    WazuhAlertSummary,
    WazuhConnectionStatus,
    WazuhHealthResponse,
    WazuhManagerInfo,
    WazuhSyncRequest,
    WazuhSyncStats,
)

logger = logging.getLogger("air.wazuh.service")

_SYNC_LOCK = threading.Lock()
_STATE_LOCK = threading.Lock()
_LAST_SYNC_AT: datetime | None = None
_LAST_SYNC_STATUS: str | None = None


def get_sync_state() -> tuple[datetime | None, str | None]:
    with _STATE_LOCK:
        return _LAST_SYNC_AT, _LAST_SYNC_STATUS


def _set_sync_state(*, status: str, at: datetime | None = None) -> None:
    global _LAST_SYNC_AT, _LAST_SYNC_STATUS
    with _STATE_LOCK:
        _LAST_SYNC_STATUS = status
        if at is not None:
            _LAST_SYNC_AT = at


def _manager_status(settings: Settings) -> WazuhConnectionStatus:
    if not settings.wazuh_manager_configured:
        return WazuhConnectionStatus(configured=False, reachable=False)

    started = time.perf_counter()
    try:
        with WazuhManagerClient.from_settings(settings) as client:
            info = client.get_info()
    except WazuhError as exc:
        return WazuhConnectionStatus(
            configured=True,
            reachable=False,
            latency_ms=_elapsed_ms(started),
            detail=exc.message,
            error_category=exc.category.value,
        )
    return WazuhConnectionStatus(
        configured=True,
        reachable=True,
        latency_ms=_elapsed_ms(started),
        version=info.get("version"),
        detail="Wazuh Manager API reachable.",
    )


def _indexer_status(settings: Settings) -> WazuhConnectionStatus:
    if not settings.wazuh_indexer_configured:
        return WazuhConnectionStatus(configured=False, reachable=False)

    started = time.perf_counter()
    try:
        with WazuhIndexerClient.from_settings(settings) as client:
            info = client.get_cluster_info()
            index_available = client.index_exists()
    except WazuhError as exc:
        return WazuhConnectionStatus(
            configured=True,
            reachable=False,
            latency_ms=_elapsed_ms(started),
            detail=exc.message,
            error_category=exc.category.value,
        )
    return WazuhConnectionStatus(
        configured=True,
        reachable=True,
        latency_ms=_elapsed_ms(started),
        version=info.get("version"),
        detail=(
            f"Alert index pattern '{settings.wazuh_indexer_alerts_index}' is available."
            if index_available
            else f"Alert index pattern '{settings.wazuh_indexer_alerts_index}' was not found."
        ),
        error_category=None if index_available else WazuhErrorCategory.INDEX_NOT_FOUND.value,
    )


def build_health(settings: Settings | None = None) -> WazuhHealthResponse:
    settings = settings or get_settings()
    manager = _manager_status(settings)
    indexer = _indexer_status(settings)
    last_sync_at, last_sync_status = get_sync_state()

    if not settings.wazuh_manager_configured and not settings.wazuh_indexer_configured:
        status = "not_configured"
    elif (
        settings.wazuh_manager_configured
        and settings.wazuh_indexer_configured
        and manager.reachable
        and indexer.reachable
        and indexer.error_category is None
    ):
        status = "ok"
    else:
        status = "degraded"

    return WazuhHealthResponse(
        status=status,
        manager=manager,
        indexer=indexer,
        alerts_index=settings.wazuh_indexer_alerts_index,
        last_sync_at=last_sync_at,
        last_sync_status=last_sync_status,
        timestamp=datetime.now(UTC),
    )


def get_manager_info(client: WazuhManagerClient) -> WazuhManagerInfo:
    return WazuhManagerInfo(connected=True, **client.get_info())


def list_agents(
    client: WazuhManagerClient,
    *,
    limit: int,
    offset: int,
    status: str | None = None,
    search: str | None = None,
) -> WazuhAgentList:
    items, total = client.list_agents(
        limit=limit,
        offset=offset,
        status=status,
        search=search,
    )
    return WazuhAgentList(
        total=total,
        limit=limit,
        offset=offset,
        items=[WazuhAgent.model_validate(item) for item in items],
    )


def get_agent(client: WazuhManagerClient, agent_id: str) -> WazuhAgent:
    return WazuhAgent.model_validate(client.get_agent(agent_id))


def resolve_search_window(
    *,
    since: datetime | None,
    until: datetime | None,
    default_lookback_minutes: int,
    max_window_hours: int,
    now: datetime | None = None,
) -> tuple[datetime, datetime]:
    current = (now or datetime.now(UTC)).astimezone(UTC)
    if since is None and until is None:
        since, until = default_window(
            lookback_minutes=default_lookback_minutes,
            now=current,
        )
    elif since is not None and until is None:
        until = current
    elif since is None and until is not None:
        since = until - timedelta(minutes=default_lookback_minutes)
    assert since is not None and until is not None
    return normalize_time_window(
        since,
        until,
        max_window_hours=max_window_hours,
    )


def search_alerts(
    client: WazuhIndexerClient,
    *,
    since: datetime,
    until: datetime,
    limit: int,
    offset: int,
    min_level: int | None = None,
    max_level: int | None = None,
    agent_name: str | None = None,
    rule_id: str | None = None,
    sort_order: str = "desc",
) -> WazuhAlertSearchResponse:
    total, hits = client.search_alerts(
        since=since,
        until=until,
        limit=limit,
        offset=offset,
        min_level=min_level,
        max_level=max_level,
        agent_name=agent_name,
        rule_id=rule_id,
        sort_order=sort_order,
    )

    items: list[WazuhAlertSummary] = []
    skipped = 0
    for hit in hits:
        try:
            normalized = normalize_wazuh_alert(hit)
        except InvalidWazuhAlert:
            skipped += 1
            continue
        items.append(WazuhAlertSummary.model_validate(alert_to_dto(normalized)))
    if skipped:
        logger.warning(
            "Skipped %s malformed Wazuh alert document(s) while listing alerts.",
            skipped,
        )

    return WazuhAlertSearchResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=items,
    )


def get_alert(client: WazuhIndexerClient, alert_id: str) -> WazuhAlertDetail:
    hit = client.get_alert(alert_id)
    try:
        normalized = normalize_wazuh_alert(hit)
    except InvalidWazuhAlert:
        raise invalid_response("Indexer") from None
    return WazuhAlertDetail.model_validate(
        alert_to_dto(normalized, include_raw=True)
    )


def sync_wazuh_alerts(
    session: Session,
    *,
    indexer_client: WazuhIndexerClient,
    request: WazuhSyncRequest | None = None,
    settings: Settings | None = None,
) -> WazuhSyncStats:
    """Fetch recent Wazuh alerts and insert new normalized rows.

    Existing alerts are never deleted or rewritten, so analyst triage state is preserved.
    Deduplication uses ``alerts.wazuh_alert_id``. Only one synchronization run is allowed
    per API process at a time.
    """

    settings = settings or get_settings()
    if not settings.wazuh_indexer_configured:
        raise not_configured("Indexer")

    if not _SYNC_LOCK.acquire(blocking=False):
        raise ConflictError("A Wazuh alert synchronization is already running.")

    _set_sync_state(status="running")
    started = time.perf_counter()
    try:
        stats = _run_sync(
            session,
            indexer_client=indexer_client,
            request=request,
            settings=settings,
        )
    except Exception:
        _set_sync_state(status="failed")
        session.rollback()
        raise
    finally:
        _SYNC_LOCK.release()

    _set_sync_state(status="completed", at=stats.completed_at)
    return stats


def _run_sync(
    session: Session,
    *,
    indexer_client: WazuhIndexerClient,
    request: WazuhSyncRequest | None,
    settings: Settings,
) -> WazuhSyncStats:
    now = datetime.now(UTC)
    if request is not None and request.since is not None and request.until is not None:
        since, until = normalize_time_window(
            request.since,
            request.until,
            max_window_hours=settings.wazuh_sync_max_window_hours,
        )
    else:
        lookback = (
            request.lookback_minutes
            if request is not None and request.lookback_minutes is not None
            else settings.wazuh_sync_lookback_minutes
        )
        since, until = default_window(lookback_minutes=lookback, now=now)
        since, until = normalize_time_window(
            since,
            until,
            max_window_hours=settings.wazuh_sync_max_window_hours,
        )

    max_alerts = (
        request.max_alerts
        if request is not None and request.max_alerts is not None
        else settings.wazuh_max_alerts_per_sync
    )
    page_size = min(settings.wazuh_sync_page_size, max_alerts)

    fetched = created = duplicates = skipped_invalid = pages = 0
    offset = 0
    started = time.perf_counter()

    try:
        while fetched < max_alerts:
            remaining = max_alerts - fetched
            total, hits = indexer_client.search_alerts(
                since=since,
                until=until,
                limit=min(page_size, remaining),
                offset=offset,
                sort_order="desc",
            )
            if not hits:
                break

            pages += 1
            fetched += len(hits)
            offset += len(hits)

            normalized: list[NormalizedAlert] = []
            for hit in hits:
                try:
                    normalized.append(normalize_wazuh_alert(hit))
                except InvalidWazuhAlert:
                    skipped_invalid += 1

            created_now, duplicate_count = _insert_new_alerts(session, normalized)
            created += created_now
            duplicates += duplicate_count

            if len(hits) < page_size or offset >= total:
                break
    except WazuhError:
        raise
    except SQLAlchemyError:
        logger.warning("Wazuh synchronization failed while writing to PostgreSQL.")
        raise
    except Exception:
        logger.exception("Unexpected Wazuh synchronization failure.")
        raise

    session.commit()
    completed_at = datetime.now(UTC)
    return WazuhSyncStats(
        fetched=fetched,
        created=created,
        duplicates=duplicates,
        skipped_invalid=skipped_invalid,
        pages=pages,
        window_start=since,
        window_end=until,
        duration_ms=_elapsed_ms(started),
        completed_at=completed_at,
    )


def _insert_new_alerts(
    session: Session,
    normalized: list[NormalizedAlert],
) -> tuple[int, int]:
    if not normalized:
        return 0, 0

    identifiers = [alert.wazuh_alert_id for alert in normalized]
    existing = set(
        session.scalars(
            select(Alert.wazuh_alert_id).where(Alert.wazuh_alert_id.in_(identifiers))
        ).all()
    )

    selected: list[NormalizedAlert] = []
    duplicates = 0
    for alert in normalized:
        if alert.wazuh_alert_id in existing:
            duplicates += 1
            continue
        existing.add(alert.wazuh_alert_id)
        selected.append(alert)

    if not selected:
        return 0, duplicates

    try:
        with session.begin_nested():
            session.add_all([_to_model(alert) for alert in selected])
            session.flush()
        return len(selected), duplicates
    except IntegrityError:
        # A concurrent process inserted one of these IDs. The savepoint was rolled
        # back; retry individually so the remaining alerts still persist.
        logger.info("Wazuh alert insert conflict; retrying the batch per alert.")

    inserted = 0
    for alert in selected:
        try:
            with session.begin_nested():
                session.add(_to_model(alert))
                session.flush()
            inserted += 1
        except IntegrityError:
            duplicates += 1
    return inserted, duplicates


def _to_model(alert: NormalizedAlert) -> Alert:
    return Alert(
        wazuh_alert_id=alert.wazuh_alert_id,
        rule_id=alert.rule_id,
        rule_level=alert.rule_level,
        rule_description=alert.rule_description,
        source_ip=alert.source_ip,
        destination_ip=alert.destination_ip,
        source_port=alert.source_port,
        destination_port=alert.destination_port,
        protocol=alert.protocol,
        agent_name=alert.agent_name,
        manager_name=alert.manager_name,
        decoder_name=alert.decoder_name,
        alert_timestamp=alert.alert_timestamp,
        raw_alert=alert.raw_alert,
        status="new",
    )


def _elapsed_ms(started: float) -> float:
    return round((time.perf_counter() - started) * 1000, 2)
