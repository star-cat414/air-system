"""Response action audit records.

An action record is a request/result log. It does not execute firewall operations and it
does not grant infrastructure access.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.base import utc_now

if TYPE_CHECKING:
    from app.models.incident import Incident
    from app.models.user import User


class ResponseAction(Base):
    __tablename__ = "response_actions"
    __table_args__ = (
        CheckConstraint(
            "action_type IN ('block_ip', 'unblock_ip')",
            name="action_type_valid",
        ),
        CheckConstraint(
            "execution_status IN "
            "('pending', 'running', 'succeeded', 'failed', 'skipped')",
            name="execution_status_valid",
        ),
        CheckConstraint(
            "execution_mode IN ('manual', 'automatic', 'dry_run')",
            name="execution_mode_valid",
        ),
        Index("ix_response_actions_incident_id", "incident_id"),
        Index("ix_response_actions_requested_by", "requested_by"),
        Index("ix_response_actions_execution_status", "execution_status"),
        Index("ix_response_actions_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("incidents.id", ondelete="RESTRICT"),
        nullable=False,
    )
    action_type: Mapped[str] = mapped_column(String(32), nullable=False)
    target_ip: Mapped[str] = mapped_column(INET, nullable=False)
    execution_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="pending",
        server_default=text("'pending'"),
    )
    execution_mode: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="manual",
        server_default=text("'manual'"),
    )
    requested_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    executed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    result: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    incident: Mapped[Incident] = relationship(
        back_populates="response_actions",
    )
    requested_by_user: Mapped[User | None] = relationship(
        back_populates="response_actions",
    )
