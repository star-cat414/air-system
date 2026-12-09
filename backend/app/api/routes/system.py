"""System-level API routes."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.database_health import DatabaseHealthResponse
from app.schemas.errors import ErrorResponse
from app.schemas.health import HealthResponse
from app.services.health_service import build_system_health, check_database_health

router = APIRouter(prefix="/system", tags=["system"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Get control-plane health",
    description=(
        "Reports API liveness and database connectivity. Returns HTTP 200 while the API "
        "process is alive; inspect the status field and component states for degradation."
    ),
)
def health() -> HealthResponse:
    return build_system_health()


@router.get(
    "/database-health",
    response_model=DatabaseHealthResponse,
    summary="Check PostgreSQL connectivity",
    description=(
        "Returns the active database name when PostgreSQL is reachable. The response never "
        "contains connection strings, credentials or driver error details."
    ),
    responses={
        503: {
            "model": ErrorResponse,
            "description": "PostgreSQL is unavailable.",
        }
    },
)
def database_health(session: Session = Depends(get_db)) -> DatabaseHealthResponse:
    return check_database_health(session)
