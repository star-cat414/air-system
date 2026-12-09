"""Normalized security alert model.

Wazuh remains the source of truth for alert identifiers and the original JSON payload.
Suricata and Nginx events arrive through Wazuh decoders, so their original event is preserved
in ``raw_alert`` as well.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.associations import incident_alerts
from app.models.base import utc_now

if TYPE_CHECKING:
    from app.models.incident import Incident


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        CheckConstraint(
            "rule_level BETWEEN 0 AND 15",
            name="rule_level_range",
        ),
        CheckConstraint(
            "source_port IS NULL OR source_port BETWEEN 0 AND 65535",
            name="source_port_range",
        ),
        CheckConstraint(
            "destination_port IS NULL OR destination_port BETWEEN 0 AND 65535",
            name="destination_port_range",
        ),
        CheckConstraint(
            "status IN ('new', 'acknowledged', 'triaged', 'closed', 'false_positive')",
            name="status_valid",
        ),
        Index("ix_alerts_alert_timestamp", "alert_timestamp"),
        Index("ix_alerts_rule_level", "rule_level"),
        Index("ix_alerts_source_ip", "source_ip"),
        Index("ix_alerts_destination_ip", "destination_ip"),
        Index("ix_alerts_status", "status"),
        Index("ix_alerts_decoder_name", "decoder_name"),
        Index("ix_alerts_raw_alert_gin", "raw_alert", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    wazuh_alert_id: Mapped[str | None] = mapped_column(
        String(128),
        nullable=True,
        unique=True,
    )
    rule_id: Mapped[str] = mapped_column(String(64), nullable=False)
    rule_level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    rule_description: Mapped[str] = mapped_column(Text, nullable=False)
    source_ip: Mapped[str | None] = mapped_column(INET, nullable=True)
    destination_ip: Mapped[str | None] = mapped_column(INET, nullable=True)
    source_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    destination_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    protocol: Mapped[str | None] = mapped_column(String(16), nullable=True)
    agent_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    manager_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    decoder_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    alert_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    raw_alert: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="new",
        server_default=text("'new'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    incidents: Mapped[list[Incident]] = relationship(
        secondary=incident_alerts,
        back_populates="alerts",
    )
