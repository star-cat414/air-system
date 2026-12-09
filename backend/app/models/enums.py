"""Application-level enumerations shared by ORM models and Pydantic schemas."""

from enum import StrEnum


class AlertStatus(StrEnum):
    NEW = "new"
    ACKNOWLEDGED = "acknowledged"
    TRIAGED = "triaged"
    CLOSED = "closed"
    FALSE_POSITIVE = "false_positive"


class IncidentSeverity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class IncidentStatus(StrEnum):
    # Phase 6 lifecycle. The Phase 2 "contained" value is retired by migration
    # c6e8b3d5a729 (no incident rows used it); containment/response execution
    # belongs to later phases, not to the incident status lifecycle.
    NEW = "new"
    OPEN = "open"
    INVESTIGATING = "investigating"
    RESOLVED = "resolved"
    CLOSED = "closed"


class BlockedIPSource(StrEnum):
    MANUAL = "manual"
    AUTOMATIC = "automatic"
    POLICY = "policy"


class BlockedIPStatus(StrEnum):
    ACTIVE = "active"
    EXPIRED = "expired"
    UNBLOCKED = "unblocked"


class ResponseActionType(StrEnum):
    BLOCK_IP = "block_ip"
    UNBLOCK_IP = "unblock_ip"


class ResponseExecutionStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    SKIPPED = "skipped"


class ResponseExecutionMode(StrEnum):
    MANUAL = "manual"
    AUTOMATIC = "automatic"
    DRY_RUN = "dry_run"


class SystemComponentStatus(StrEnum):
    OK = "ok"
    DEGRADED = "degraded"
    UNAVAILABLE = "unavailable"
    UNKNOWN = "unknown"
