"""System-level API routes."""

from fastapi import APIRouter

from app.schemas.health import HealthResponse
from app.services.health_service import build_system_health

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
