"""Phase 17 AI attack-intelligence tests.

PostgreSQL/API tests require TEST_DATABASE_URL (``*_test`` database) and
run in rolled-back transactions, like the other phase suites. The rule
helper is faked in-process: no SSH, no real rule files, no real engines.
"""

from __future__ import annotations

import os
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, func, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.init_db import seed_default_roles
from app.db.session import get_db
from app.main import app
from app.models.ai_intelligence import (
    AiRuleRecommendation,
    AttackPattern,
    DetectionRule,
)
from app.models.alert import Alert
from app.models.role import Role
from app.models.user import User
from app.api.routes.ai_intelligence import get_rule_helper_client
from app.services.ai_intelligence import generators, miner, validators

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STRONG_PASSWORD = "Str0ng!Password#2026"


def _test_url() -> str:
    raw = os.environ.get("TEST_DATABASE_URL")
    if not raw:
        pytest.skip("TEST_DATABASE_URL is not set; skipping PostgreSQL tests.")
    url = make_url(raw)
    if not url.database or not url.database.endswith("_test"):
        pytest.fail("TEST_DATABASE_URL database name must end with '_test'.", pytrace=False)
    return raw


@pytest.fixture(scope="module")
def ai_engine() -> Iterator[Engine]:
    url = _test_url()
    alembic_cfg = Config(os.path.join(BACKEND_DIR, "alembic.ini"))
    alembic_cfg.attributes["sqlalchemy_url"] = url
    command.upgrade(alembic_cfg, "head")
    engine = create_engine(url, pool_pre_ping=True, connect_args={"options": "-c timezone=UTC"})
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(ai_engine: Engine) -> Iterator[Session]:
    connection = ai_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def users(db_session: Session) -> dict[str, User]:
    seed_default_roles(db_session)
    db_session.flush()
    roles = {role.name: role for role in db_session.scalars(select(Role)).all()}
    created: dict[str, User] = {}
    for key, username, role_name in (
        ("administrator", "ai-admin", "administrator"),
        ("analyst", "ai-analyst", "analyst"),
        ("viewer", "ai-viewer", "viewer"),
    ):
        user = User(
            username=username,
            email=f"{username}@example.com",
            hashed_password=hash_password(STRONG_PASSWORD),
            is_active=True,
        )
        user.roles = [roles[role_name]]
        db_session.add(user)
        created[key] = user
    db_session.flush()
    return created


def auth_header(user: User) -> dict[str, str]:
    token, _ = create_access_token(user)
    return {"Authorization": f"Bearer {token}"}


class FakeRuleHelper:
    """In-memory stand-in for the Ubuntu rule helper (no SSH, no files)."""

    def __init__(self) -> None:
        self.installed: dict[tuple[str, str], dict[str, Any]] = {}
        self.calls: list[tuple] = []
        self.existing = [
            {"engine": "suricata", "rule_id": "1000001", "name": "ET existing scan rule",
             "severity": "2", "content": "alert tcp any any -> $HOME_NET any (msg:\"ET SCAN test\"; sid:1000001; rev:1;)"},
            {"engine": "wazuh", "rule_id": "100101", "name": "Nginx HTTP 401 Unauthorized access attempt.",
             "severity": "5", "content": '<rule id="100101" level="5"><if_sid>31101</if_sid><id>^401$</id><description>x</description></rule>'},
        ]

    def _max(self, engine: str) -> int:
        ids = [int(r["rule_id"]) for r in self.existing if r["engine"] == engine]
        ids += [int(rid) for (eng, rid) in self.installed if eng == engine]
        return max(ids, default=0)

    def status(self) -> dict[str, Any]:
        return {"suricata_max_sid": self._max("suricata"), "wazuh_max_id": self._max("wazuh")}

    def list_rules(self, engine: str) -> list[dict[str, Any]]:
        out = [dict(r) for r in self.existing if r["engine"] == engine]
        out += [dict(r) for (eng, _), r in self.installed.items() if eng == engine]
        return out

    def install(self, *, engine: str, rule_id: str, content: str) -> dict[str, Any]:
        self.calls.append(("install", engine, rule_id))
        # Suricata content may carry several lines/sids; register the first.
        self.installed[(engine, rule_id)] = {
            "engine": engine, "rule_id": rule_id, "name": "AI rule",
            "severity": "2", "content": content,
        }
        return {"success": True, "backup_path": "/tmp/fake-backup", "file_path": "/fake/local.rules"}

    def rollback(self, *, engine: str, rule_id: str, previous_content: str | None) -> dict[str, Any]:
        self.calls.append(("rollback", engine, rule_id))
        self.installed.pop((engine, rule_id), None)
        return {"success": True, "backup_path": "/tmp/fake-backup"}

    def set_enabled(self, *, engine: str, rule_id: str, enabled: bool) -> dict[str, Any]:
        self.calls.append(("set_enabled", engine, rule_id, enabled))
        return {"success": True}


@pytest.fixture()
def fake_helper() -> FakeRuleHelper:
    return FakeRuleHelper()


@pytest.fixture()
def test_settings() -> Settings:
    return Settings(ubuntu_firewall_enabled=False, ubuntu_firewall_dry_run=True)


@pytest.fixture()
def api(db_session: Session, fake_helper: FakeRuleHelper, test_settings: Settings) -> Iterator[TestClient]:
    def override_db() -> Iterator[Session]:
        yield db_session

    def override_helper() -> Iterator[FakeRuleHelper]:
        yield fake_helper

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_rule_helper_client] = override_helper
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()


def make_alert(
    session: Session,
    *,
    rule_id: str,
    description: str,
    source_ip: str = "203.0.113.50",
    level: int = 10,
    decoder: str = "sshd",
    source_type: str = "wazuh",
    path: str | None = None,
    minutes_ago: int = 30,
) -> Alert:
    alert = Alert(
        wazuh_alert_id=f"ai-test-{uuid.uuid4()}",
        rule_id=rule_id,
        rule_level=level,
        rule_description=description,
        source_ip=source_ip,
        decoder_name=decoder,
        source_type=source_type,
        request_path=path,
        alert_timestamp=datetime.now(UTC) - timedelta(minutes=minutes_ago),
        raw_alert={},
    )
    session.add(alert)
    session.flush()
    return alert


def seed_attack_surface(session: Session) -> None:
    for i in range(12):
        make_alert(session, rule_id="5760", description="sshd: authentication failed.",
                   level=5, minutes_ago=120 - i * 3)
    for i in range(6):
        make_alert(session, rule_id="31105", description="XSS (Cross Site Scripting) attempt.",
                   level=6, decoder="web", source_type="nginx",
                   path="/login.php?username=<script>alert(1)</script>", minutes_ago=60 - i)
    for i in range(4):
        make_alert(session, rule_id="31103", description="SQL injection attempt.",
                   level=8, decoder="web", source_type="nginx",
                   path="/item?id=1 UNION SELECT user FROM users", minutes_ago=50 - i)


# --------------------------------------------------------------------------- #
# Miner / generator / validator units (no DB)
# --------------------------------------------------------------------------- #


def test_generators_emit_unique_structured_rules() -> None:
    draft = miner.PatternDraft(
        pattern_key="web-xss-payloads", name="XSS payloads in web requests", category="xss",
        detection_source="nginx", target_engine="suricata", risk_level="high",
        event_count=9, first_seen=None, last_seen=None,
        evidence={"tokens": {"<script": 5, "onerror": 3}},
    )
    generated = generators.generate(draft, proposed_id=1000200)
    sids = [ln.split("sid:")[1].split(";")[0] for ln in generated.content.splitlines() if "sid:" in ln]
    assert sids == ["1000200", "1000201"]
    syntax = validators.validate_syntax(generated.content, "suricata", set())
    assert syntax.passed, syntax.details
    safety = validators.validate_safety(generated.content, "suricata")
    assert safety.passed, safety.details
    functional = validators.validate_functional(
        generated.content, "suricata",
        {"sample_paths": ["/login.php?username=<script>alert(1)</script>"]},
    )
    assert functional.passed, functional.details

    ssh_draft = miner.PatternDraft(
        pattern_key="ssh-auth-failure-burst", name="SSH failures", category="ssh_brute_force",
        detection_source="wazuh", target_engine="wazuh", risk_level="high",
        event_count=21, first_seen=None, last_seen=None, evidence={},
    )
    ssh_rule = generators.generate(ssh_draft, proposed_id=100303)
    assert validators.validate_syntax(ssh_rule.content, "wazuh", set()).passed
    assert validators.validate_safety(ssh_rule.content, "wazuh").passed


def test_validators_reject_unsafe_broad_and_duplicate_rules() -> None:
    broad = 'alert http any any -> $HTTP_SERVERS any (msg:"too broad"; sid:1000999; rev:1;)'
    assert not validators.validate_safety(broad, "suricata").passed
    evil = 'alert http any any -> $HTTP_SERVERS any (msg:"x"; content:"$(rm -rf /)"; sid:1000998; rev:1;)'
    assert not validators.validate_safety(evil, "suricata").passed
    dup = 'alert http any any -> $HTTP_SERVERS any (msg:"dup"; content:"x"; sid:1000001; rev:1;)'
    assert not validators.validate_syntax(dup, "suricata", {"1000001"}).passed
    bad_xml = '<rule id="abc" level="99"><description>x</description></rule>'
    assert not validators.validate_syntax(bad_xml, "wazuh", set()).passed


# --------------------------------------------------------------------------- #
# API workflow (PostgreSQL test DB)
# --------------------------------------------------------------------------- #


def _discover(api: TestClient, headers: dict) -> dict:
    response = api.post("/api/ai/discover", headers=headers, json={"days": 30, "min_events": 5})
    assert response.status_code == 200, response.text
    return response.json()


def test_discover_creates_patterns_and_recommendations_deduped(
    api: TestClient, db_session: Session, users: dict[str, User]
) -> None:
    seed_attack_surface(db_session)
    db_session.flush()
    admin = auth_header(users["administrator"])

    first = _discover(api, admin)
    assert first["patterns_found"] >= 2, first
    assert first["recommendations_created"] >= 2, first

    second = _discover(api, admin)
    assert second["recommendations_created"] == 0, second

    patterns = db_session.scalars(select(AttackPattern)).all()
    keys = {p.pattern_key for p in patterns}
    assert "ssh-auth-failure-burst" in keys
    assert "web-xss-payloads" in keys


def test_validate_approve_install_and_rollback_flow(
    api: TestClient, db_session: Session, users: dict[str, User], fake_helper: FakeRuleHelper
) -> None:
    seed_attack_surface(db_session)
    db_session.flush()
    admin = auth_header(users["administrator"])
    _discover(api, admin)

    recs = api.get("/api/ai/recommendations", headers=admin, params={"status": "pending_review"}).json()["items"]
    assert recs
    rec = next(r for r in recs if r["target_engine"] == "suricata")
    rec_id = rec["id"]

    install_early = api.post(f"/api/ai/recommendations/{rec_id}/install", headers=admin)
    assert install_early.status_code == 422

    approved_without_validation = api.post(f"/api/ai/recommendations/{rec_id}/approve", headers=admin)
    assert approved_without_validation.status_code == 422

    validated = api.post(f"/api/ai/recommendations/{rec_id}/validate", headers=admin)
    assert validated.status_code == 200, validated.text
    body = validated.json()
    assert body["validation_passed"] is True, body["validations"]
    assert body["status"] == "pending_review"

    approved = api.post(f"/api/ai/recommendations/{rec_id}/approve", headers=admin)
    assert approved.status_code == 200 and approved.json()["status"] == "approved"

    installed = api.post(f"/api/ai/recommendations/{rec_id}/install", headers=admin)
    assert installed.status_code == 200, installed.text
    assert installed.json()["status"] == "installed"
    assert any(c[0] == "install" for c in fake_helper.calls)

    rules = api.get("/api/rules", headers=admin, params={"source": "ai_generated"}).json()
    assert rules["total"] >= 1
    rule_row = rules["items"][0]

    rolled = api.post(f"/api/rules/{rule_row['id']}/rollback", headers=admin)
    assert rolled.status_code == 200, rolled.text
    assert rolled.json()["enabled"] is False
    assert any(c[0] == "rollback" for c in fake_helper.calls)


def test_reject_recommendation_stops_regeneration(
    api: TestClient, db_session: Session, users: dict[str, User]
) -> None:
    seed_attack_surface(db_session)
    db_session.flush()
    admin = auth_header(users["administrator"])
    _discover(api, admin)
    recs = api.get("/api/ai/recommendations", headers=admin).json()["items"]
    target = recs[0]
    rejected = api.post(
        f"/api/ai/recommendations/{target['id']}/reject", headers=admin,
        json={"reason": "Covered by existing rule"},
    )
    assert rejected.status_code == 200 and rejected.json()["status"] == "rejected"
    again = _discover(api, admin)
    assert again["recommendations_created"] == 0


def test_ai_mutations_require_admin_permission(
    api: TestClient, db_session: Session, users: dict[str, User]
) -> None:
    seed_attack_surface(db_session)
    db_session.flush()
    admin = auth_header(users["administrator"])
    viewer = auth_header(users["viewer"])
    _discover(api, admin)
    recs = api.get("/api/ai/recommendations", headers=admin).json()["items"]
    rec_id = recs[0]["id"]

    assert api.post("/api/ai/discover", headers=viewer, json={}).status_code == 403
    assert api.post(f"/api/ai/recommendations/{rec_id}/validate", headers=viewer).status_code == 403
    assert api.post(f"/api/ai/recommendations/{rec_id}/approve", headers=viewer).status_code == 403
    assert api.post(f"/api/ai/recommendations/{rec_id}/install", headers=viewer).status_code == 403


def test_sync_existing_rules_from_host(
    api: TestClient, db_session: Session, users: dict[str, User]
) -> None:
    admin = auth_header(users["administrator"])
    result = api.post("/api/rules/sync-from-host", headers=admin)
    assert result.status_code == 200, result.text
    body = result.json()
    assert body["suricata_existing"] >= 1 and body["wazuh_existing"] >= 1

    again = api.post("/api/rules/sync-from-host", headers=admin)
    assert again.status_code == 200
    total = db_session.scalar(select(func.count()).select_from(DetectionRule))
    assert total == 2
