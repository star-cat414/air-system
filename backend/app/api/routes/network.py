"""Live network-monitoring API routes (Phase 18).

All endpoints are authenticated reads. The live snapshot is the only
Ubuntu-touching call and goes through the restricted metrics helper over
key-verified SSH with a short in-process cache — the browser never talks
to Ubuntu directly.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permissions
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.user import User
from app.services import network_service

router = APIRouter(prefix="/network", tags=["network-monitoring"])


@router.get("/live", summary="Live interface counters, connections, hosts and ports")
def live_snapshot(
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> dict:
    return network_service.get_live_snapshot(session)


@router.get("/talkers", summary="Top talkers by observed security events")
def talkers(
    hours: float = Query(default=168, ge=0.01, le=8760),
    limit: int = Query(default=10, ge=1, le=100),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> list[dict]:
    return network_service.get_talkers(session, hours=hours, limit=limit)


@router.get("/protocols", summary="Protocol distribution of Suricata events")
def protocols(
    hours: float = Query(default=168, ge=0.01, le=8760),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> list[dict]:
    return network_service.get_protocols(session, hours=hours)


@router.get("/timeseries", summary="Suricata event counts over time")
def timeseries(
    hours: float = Query(default=168, ge=0.01, le=8760),
    session: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ALERTS_READ)),
) -> list[dict]:
    return network_service.get_timeseries(session, hours=hours)
