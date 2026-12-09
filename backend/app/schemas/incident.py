"""Incident request/response contracts."""

from datetime import datetime
from uuid import UUID

from pydantic import AwareDatetime, Field, IPvAnyAddress, model_validator

from app.models.enums import IncidentSeverity, IncidentStatus
from app.schemas.base import InputModel, ORMModel


class IncidentCreate(InputModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    severity: IncidentSeverity = IncidentSeverity.MEDIUM
    status: IncidentStatus = IncidentStatus.OPEN
    source_ip: IPvAnyAddress | None = None
    incident_type: str = Field(default="unknown", min_length=1, max_length=64)
    assigned_user_id: UUID | None = None
    first_seen: AwareDatetime | None = None
    last_seen: AwareDatetime | None = None
    resolved_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_timeline(self) -> "IncidentCreate":
        if self.first_seen and self.last_seen and self.last_seen < self.first_seen:
            raise ValueError("last_seen cannot be earlier than first_seen.")
        if self.first_seen and self.resolved_at and self.resolved_at < self.first_seen:
            raise ValueError("resolved_at cannot be earlier than first_seen.")
        return self


class IncidentRead(IncidentCreate, ORMModel):
    id: UUID
    assigned_user_id: UUID | None
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime
