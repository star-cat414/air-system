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
from app.integrations.ubuntu_firewall.firewall_client import UbuntuFirewallClient
from app.services import wazuh_service
from app.services.response_engine import engine as response_engine

logger = logging.getLogger("air.wazuh.scheduler")

_task: asyncio.Task[None] | None = None
_expiration_task: asyncio.Task[None] | None = None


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


async def _run_expiration_periodically(interval_seconds: int) -> None:
    while True:
        await asyncio.sleep(interval_seconds)
        await asyncio.to_thread(_expire_once)


def _expire_once() -> None:
    settings = get_settings()
    if not settings.ubuntu_firewall_enabled:
        return
    try:
        with SessionLocal() as session:
            client = UbuntuFirewallClient.from_settings(settings)
            result = response_engine.expire_blocks(session, client, settings=settings)
            session.commit()
    except Exception:  # noqa: BLE001 - the scheduler must not crash the app
        logger.exception("Scheduled block expiration sweep failed unexpectedly.")
        return
    if result.get("processed"):
        logger.info(
            "Block expiration sweep completed (processed=%s succeeded=%s failed=%s).",
            result["processed"], result["succeeded"], result["failed"],
        )


def start_scheduler() -> asyncio.Task[None] | None:
    """Start schedulers once per process when explicitly enabled.

    Wazuh sync starts only with `WAZUH_SYNC_ENABLED`; the Phase 9 expiration
    sweep starts when the firewall integration is enabled. Both are
    single-process only and never run in the testing environment.
    """

    global _task, _expiration_task
    settings = get_settings()
    if getattr(settings, "environment", None) == "testing":
        return None

    want_sync = bool(getattr(settings, "wazuh_sync_enabled", False))
    if want_sync and not settings.wazuh_indexer_configured:
        logger.warning(
            "WAZUH_SYNC_ENABLED is true but WAZUH_INDEXER_URL is not configured; "
            "background synchronization was not started."
        )
        want_sync = False
    want_expiry = bool(getattr(settings, "ubuntu_firewall_enabled", False))

    if not want_sync and not want_expiry:
        return None

    if want_sync and (_task is None or _task.done()):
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
    if want_expiry and (_expiration_task is None or _expiration_task.done()):
        poll = int(getattr(settings, "response_expiration_poll_seconds", 60))
        _expiration_task = asyncio.create_task(
            _run_expiration_periodically(poll),
            name="response-expiration-scheduler",
        )
        logger.info("Block expiration sweep enabled (poll=%ss, single-process only).", poll)

    if _task is not None and not _task.done():
        return _task
    return _expiration_task


async def stop_scheduler() -> None:
    global _task, _expiration_task
    tasks = [task for task in (_task, _expiration_task) if task is not None]
    _task = None
    _expiration_task = None
    for task in tasks:
        task.cancel()
    for task in tasks:
        try:
            await task
        except asyncio.CancelledError:
            pass
