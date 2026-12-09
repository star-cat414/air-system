"""Reference-data initialization.

This module does not create tables. Apply migrations with Alembic first:

    alembic upgrade head

It seeds only role names/descriptions. It never creates users, passwords or API tokens.
"""

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import session_scope
from app.models.role import Role

logger = logging.getLogger("air.init_db")

DEFAULT_ROLES: dict[str, str] = {
    "administrator": "Full platform administration, user management and configuration access.",
    "analyst": "Alert triage, incident investigation and incident assignment.",
    "operator": "Authorized manual firewall response operations and action history.",
    "viewer": "Read-only visibility retained from Phase 2; cannot mutate anything.",
}


def seed_default_roles(session: Session) -> list[str]:
    """Create any missing default roles and return the names that were added."""

    created: list[str] = []
    for name, description in DEFAULT_ROLES.items():
        exists = session.scalar(select(Role.id).where(Role.name == name))
        if exists is None:
            session.add(Role(name=name, description=description))
            created.append(name)

    if created:
        session.flush()
    return created


def main() -> None:
    with session_scope() as session:
        created = seed_default_roles(session)

    if created:
        logger.info("Created default roles: %s", ", ".join(created))
        print(f"Created roles: {', '.join(created)}")
    else:
        print("Default roles already exist; nothing to do.")


if __name__ == "__main__":
    main()
