"""Policy request/response contracts for the future policy engine."""

from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.models.enums import ResponseActionType
from app.schemas.base import InputModel, ORMModel


class PolicyCreate(InputModel):
    name: str = Field(min_length=1, max_length=128)
    description: str | None = None
    severity_threshold: int = Field(ge=0, le=15)
    max_alert_count: int = Field(ge=1)
    time_window_seconds: int = Field(ge=1)
    action_type: ResponseActionType
    is_enabled: bool = False
    requires_approval: bool = True
    created_by: UUID | None = None


class PolicyRead(PolicyCreate, ORMModel):
    id: UUID
    created_at: datetime
    updated_at: datetime
