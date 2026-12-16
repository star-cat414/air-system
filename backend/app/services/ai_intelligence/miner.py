"""Attack pattern discovery over locally stored alerts.

Deterministic clustering (no external service required): each pattern type
groups stored alerts by behavior signature and, above a minimum volume,
produces a PatternDraft with sanitized evidence for rule generation.
Behavior-level keys (not per-IP) keep recommendations deduplicated.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import unquote

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.alert import Alert

SSH_FAIL_RULES = ("5760", "5763", "5758", "5503", "2502", "2501")
XSS_TOKENS = ("<script", "onerror", "javascript:", "<svg", "<iframe", "alert(")
SQLI_TOKENS = ("union select", "sleep(", "information_schema", "or 1=1", "drop table", "benchmark(")
TRAVERSAL_TOKENS = ("../", "etc/passwd", "..%2f", "%2e%2e", "boot.ini", "..;/")
SCANNER_TOKENS = ("sqlmap", "nikto", "nmap", "masscan", "zgrab")


@dataclass
class PatternDraft:
    pattern_key: str
    name: str
    category: str
    detection_source: str
    target_engine: str
    risk_level: str
    event_count: int
    first_seen: datetime | None
    last_seen: datetime | None
    evidence: dict[str, Any] = field(default_factory=dict)


def _risk(count: int, max_level: int | None) -> str:
    if count >= 50 or (max_level or 0) >= 10:
        return "high"
    if count >= 15 or (max_level or 0) >= 7:
        return "medium"
    return "low"


def _token_counts(samples: list[str], tokens: tuple[str, ...]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for sample in samples:
        lowered = sample.lower()
        for token in tokens:
            if token in lowered:
                counts[token] = counts.get(token, 0) + 1
    return counts


def _base_query(session: Session, since: datetime):
    return session.query(Alert).where(Alert.alert_timestamp >= since)


def _stats(session: Session, condition) -> tuple[int, datetime | None, datetime | None, int | None]:
    count, first_seen, last_seen, max_level = session.execute(
        select(
            func.count(Alert.id),
            func.min(Alert.alert_timestamp),
            func.max(Alert.alert_timestamp),
            func.max(Alert.rule_level),
        ).where(condition)
    ).one()
    return int(count or 0), first_seen, last_seen, max_level


def _top_ips(session: Session, condition, limit: int = 5) -> list[dict[str, Any]]:
    rows = session.execute(
        select(Alert.source_ip, func.count(Alert.id).label("cnt"))
        .where(condition, Alert.source_ip.is_not(None))
        .group_by(Alert.source_ip)
        .order_by(func.count(Alert.id).desc())
        .limit(limit)
    ).all()
    return [{"ip": str(ip), "count": int(cnt)} for ip, cnt in rows]


def _samples(session: Session, condition, limit: int = 20) -> list[Alert]:
    return list(
        session.scalars(
            select(Alert)
            .where(condition)
            .order_by(Alert.alert_timestamp.desc())
            .limit(limit)
        ).all()
    )


def _paths_and_tokens(samples: list[Alert], tokens: tuple[str, ...]) -> tuple[list[str], dict[str, int]]:
    raw_paths = [(a.request_path or "") for a in samples]
    decoded = [unquote(p) for p in raw_paths]
    counts = _token_counts(raw_paths + decoded, tokens)
    display = [unquote(p)[:200] for p in raw_paths[:5]]
    return display, counts


def discover_drafts(
    session: Session, *, days: int = 30, min_events: int = 5
) -> list[PatternDraft]:
    since = datetime.now(UTC) - timedelta(days=days)
    drafts: list[PatternDraft] = []

    def window():
        return Alert.alert_timestamp >= since

    # 1) SSH authentication failure bursts (brute-force behavior).
    ssh_cond = or_(
        Alert.rule_id.in_(SSH_FAIL_RULES),
        (Alert.decoder_name == "sshd") & Alert.rule_description.ilike("%authentication failed%"),
    )
    count, first, last, max_level = _stats(session, ssh_cond & window())
    if count >= min_events:
        sample_rows = _samples(session, ssh_cond & window(), limit=50)
        drafts.append(PatternDraft(
            pattern_key="ssh-auth-failure-burst",
            name="Repeated SSH authentication failures",
            category="ssh_brute_force",
            detection_source="wazuh",
            target_engine="wazuh",
            risk_level=_risk(count, max_level),
            event_count=count, first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, ssh_cond & window()),
                "sample_alert_ids": [str(a.id) for a in sample_rows[:5]],
                "rule_ids": sorted({a.rule_id for a in sample_rows}),
                "sample_events": [
                    {"ts": a.alert_timestamp.isoformat() if a.alert_timestamp else None,
                     "srcip": str(a.source_ip) if a.source_ip else None}
                    for a in sample_rows
                ],
            },
        ))

    # 2) XSS payloads in web requests.
    xss_cond = or_(
        Alert.rule_id == "31105",
        *(_path_token_conditions(XSS_TOKENS)),
    )
    count, first, last, max_level = _stats(session, xss_cond & window())
    if count >= min_events:
        samples = _samples(session, xss_cond & window())
        paths, counts = _paths_and_tokens(samples, XSS_TOKENS)
        drafts.append(PatternDraft(
            pattern_key="web-xss-payloads", name="XSS payloads in web requests",
            category="xss", detection_source="nginx", target_engine="suricata",
            risk_level=_risk(count, max_level), event_count=count,
            first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, xss_cond & window()),
                "sample_alert_ids": [str(a.id) for a in samples[:5]],
                "sample_paths": paths, "tokens": counts,
                "rule_ids": sorted({a.rule_id for a in samples}),
            },
        ))

    # 3) SQL injection payloads.
    sqli_cond = or_(Alert.rule_id == "31103", *(_path_token_conditions(SQLI_TOKENS)))
    count, first, last, max_level = _stats(session, sqli_cond & window())
    if count >= min_events:
        samples = _samples(session, sqli_cond & window())
        paths, counts = _paths_and_tokens(samples, SQLI_TOKENS)
        drafts.append(PatternDraft(
            pattern_key="web-sqli-payloads", name="SQL injection payloads",
            category="sql_injection", detection_source="nginx", target_engine="suricata",
            risk_level=_risk(count, max_level), event_count=count,
            first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, sqli_cond & window()),
                "sample_alert_ids": [str(a.id) for a in samples[:5]],
                "sample_paths": paths, "tokens": counts,
                "rule_ids": sorted({a.rule_id for a in samples}),
            },
        ))

    # 4) Directory traversal attempts.
    trav_cond = or_(
        Alert.rule_id.in_(("31516", "31110")),
        *(_path_token_conditions(TRAVERSAL_TOKENS)),
    )
    count, first, last, max_level = _stats(session, trav_cond & window())
    if count >= min_events:
        samples = _samples(session, trav_cond & window())
        paths, counts = _paths_and_tokens(samples, TRAVERSAL_TOKENS)
        drafts.append(PatternDraft(
            pattern_key="web-traversal", name="Directory traversal attempts",
            category="directory_traversal", detection_source="nginx", target_engine="suricata",
            risk_level=_risk(count, max_level), event_count=count,
            first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, trav_cond & window()),
                "sample_alert_ids": [str(a.id) for a in samples[:5]],
                "sample_paths": paths, "tokens": counts,
                "rule_ids": sorted({a.rule_id for a in samples}),
            },
        ))

    # 5) Known scanner user-agents.
    scan_cond = Alert.rule_id == "100110"
    count, first, last, max_level = _stats(session, scan_cond & window())
    if count >= min_events:
        samples = _samples(session, scan_cond & window(), limit=50)
        raw_texts = [str(a.raw_alert or "")[:2000] for a in samples]
        counts = _token_counts(raw_texts, SCANNER_TOKENS)
        paths, _ = _paths_and_tokens(samples, SCANNER_TOKENS)
        drafts.append(PatternDraft(
            pattern_key="web-scanner-ua", name="Known vulnerability-scanner activity",
            category="web_scanning", detection_source="nginx", target_engine="suricata",
            risk_level=_risk(count, max_level), event_count=count,
            first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, scan_cond & window()),
                "sample_alert_ids": [str(a.id) for a in samples[:5]],
                "sample_paths": paths, "tokens": counts,
                "rule_ids": sorted({a.rule_id for a in samples}),
            },
        ))

    # 6) Port / directory enumeration bursts.
    scanburst_cond = Alert.rule_id == "100104"
    count, first, last, max_level = _stats(session, scanburst_cond & window())
    if count >= max(3, min_events // 2):
        samples = _samples(session, scanburst_cond & window(), limit=10)
        drafts.append(PatternDraft(
            pattern_key="network-port-scan-burst", name="Port / directory enumeration bursts",
            category="port_scanning", detection_source="suricata", target_engine="suricata",
            risk_level=_risk(count, max_level), event_count=count,
            first_seen=first, last_seen=last,
            evidence={
                "top_source_ips": _top_ips(session, scanburst_cond & window()),
                "sample_alert_ids": [str(a.id) for a in samples[:5]],
                "sample_paths": [unquote(a.request_path or "")[:200] for a in samples[:5]],
                "rule_ids": ["100104"],
            },
        ))

    return drafts


def _path_token_conditions(tokens: tuple[str, ...]):
    conditions = []
    for token in tokens:
        conditions.append(Alert.request_path.ilike(f"%{token}%"))
        conditions.append(Alert.request_path.ilike(f"%{_urlencoded(token)}%"))
    return conditions


def _urlencoded(token: str) -> str:
    replacements = {"<": "%3c", ">": "%3e", " ": "%20", "(": "%28", ")": "%29", "=": "%3d"}
    result = token
    for raw, encoded in replacements.items():
        result = result.replace(raw, encoded)
    return result
