"""Lightweight in-process Wazuh synchronization scheduler.

This intentionally avoids Celery/Redis. It is safe for a single API process; with multiple
Uvicorn workers each process would schedule its own run, so deployment should keep one
worker (or move scheduling to an external job runner) until a distributed lock is added.
"""

from __future__ import annotations

import asyncio
import logging

from app.core.config import get_settings
from app.core.exceptions import ConflictError
from app.db.session import SessionLocal
from app.integrations.wazuh.exceptions import WazuhError
from app.integrations.wazuh.indexer import WazuhIndexerClient
from app.services import wazuh_service

logger = logging.getLogger("air.wazuh.scheduler")

_task: asyncio.Task[None] | None = None


async def _run_periodically(interval_seconds: int) -> None:
    # Wait one interval before the first run so application startup is never blocked
    # by Wazuh network calls.
    while True:
        await asyncio.sleep(interval_seconds)
        await asyncio.to_thread(_sync_once)


def _sync_once() -> None:
    settings = get_settings()
    if not settings.wazuh_indexer_configured:
        return

    with SessionLocal() as session:
        try:
            with WazuhIndexerClient.from_settings(settings) as client:
                stats = wazuh_service.sync_wazuh_alerts(
                    session,
                    indexer_client=client,
                    trigger="scheduled",
                )
        except ConflictError:
            logger.info("Skipped scheduled Wazuh sync because another run is active.")
        except WazuhError as exc:
            logger.warning(
                "Scheduled Wazuh sync failed (category=%s).",
                exc.category.value,
            )
        except Exception:  # noqa: BLE001 - the scheduler must not crash the app
            logger.exception("Scheduled Wazuh sync failed unexpectedly.")
        else:
            logger.info(
                "Scheduled Wazuh sync completed (fetched=%s created=%s duplicates=%s).",
                stats.fetched,
                stats.created,
                stats.duplicates,
            )


def start_scheduler() -> asyncio.Task[None] | None:
    """Start the scheduler once per process when it is explicitly enabled."""

    global _task
    settings = get_settings()
    if not settings.wazuh_sync_enabled:
        return None
    if settings.environment == "testing":
        return None
    if not settings.wazuh_indexer_configured:
        logger.warning(
            "WAZUH_SYNC_ENABLED is true but WAZUH_INDEXER_URL is not configured; "
            "background synchronization was not started."
        )
        return None
    if _task is not None and not _task.done():
        return _task

    _task = asyncio.create_task(
        _run_periodically(settings.wazuh_sync_interval_seconds),
        name="wazuh-sync-scheduler",
    )
    logger.info(
        "Wazuh background sync enabled (interval=%ss, batch=%s, lookback=%sm, "
        "single-process only).",
        settings.wazuh_sync_interval_seconds,
        settings.wazuh_sync_page_size,
        settings.wazuh_sync_lookback_minutes,
    )
    return _task


async def stop_scheduler() -> None:
    global _task
    task = _task
    _task = None
    if task is None:
        return
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
