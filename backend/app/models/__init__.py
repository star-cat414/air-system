"""Import every ORM model so SQLAlchemy metadata is complete.

Alembic imports this module before reading ``Base.metadata``.
"""

from app.models.alert import Alert
from app.models.associations import incident_alerts, user_roles
from app.models.audit_log import AuditLog
from app.models.blocked_ip import BlockedIP
from app.models.incident import Incident
from app.models.incident_note import IncidentNote
from app.models.policy import Policy
from app.models.response_action import ResponseAction
from app.models.role import Role
from app.models.system_status import SystemStatus
from app.models.user import User

__all__ = [
    "Alert",
    "AuditLog",
    "BlockedIP",
    "Incident",
    "IncidentNote",
    "Policy",
    "ResponseAction",
    "Role",
    "SystemStatus",
    "User",
    "incident_alerts",
    "user_roles",
]
