"""Alert request/response contracts."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import AwareDatetime, Field, IPvAnyAddress

from app.models.enums import AlertStatus
from app.schemas.base import InputModel, ORMModel


class AlertCreate(InputModel):
    wazuh_alert_id: str | None = Field(default=None, max_length=128)
    rule_id: str = Field(min_length=1, max_length=64)
    rule_level: int = Field(ge=0, le=15)
    rule_description: str = Field(min_length=1)
    source_ip: IPvAnyAddress | None = None
    destination_ip: IPvAnyAddress | None = None
    source_port: int | None = Field(default=None, ge=0, le=65535)
    destination_port: int | None = Field(default=None, ge=0, le=65535)
    protocol: str | None = Field(default=None, max_length=16)
    agent_name: str | None = Field(default=None, max_length=128)
    manager_name: str | None = Field(default=None, max_length=128)
    decoder_name: str | None = Field(default=None, max_length=64)
    alert_timestamp: AwareDatetime
    raw_alert: dict[str, Any] = Field(default_factory=dict)
    status: AlertStatus = AlertStatus.NEW


class AlertRead(AlertCreate, ORMModel):
    id: UUID
    created_at: datetime
