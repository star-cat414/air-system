# Phase 11 verification report

Incident Investigation & Threat Intelligence Center on top of Phases 1–10.
Verified with the full backend suite (real PostgreSQL `_test`), frontend
lint/typecheck/build, and a live smoke test against the development
database. No firewall action was executed during verification.

## Existing features inspected

- Phase 10 report/pages confirmed complete (no duplicated work): dashboard
  aggregates, alerts/incidents/firewall/policies/response pages all live.
- Phase 6 incidents: lifecycle (new/open/investigating/resolved/closed),
  many-to-many alerts, assignment, append-only notes, audit-backed timeline.
- Phase 7/9: policy decisions and response engine (mode config, approvals,
  expiration) — reused unchanged except where noted.
- Phase 8: restricted helper (`status|block|unblock`) — investigation pages
  only *display* its results; they never call it.

## New features implemented

| Feature | Result | Evidence |
|---|---|---|
| Extended lifecycle: `contained`, `false_positive` (explanation required, admin-only reopen), `informational` severity, `progress_pct` | **PASS** | Backend tests (lifecycle + severity mapping updated) |
| Destination-IP incident filter + progress column in list | **PASS** | Backend filter tests; live list render |
| Note kinds (`note`/`finding`/`false_positive`) + author/admin editing (audited) | **PASS** | Backend tests (author edit, other-analyst 403); live create+edit |
| Evidence references (validated kinds, alert existence, dedupe 409, delete audited) | **PASS** | Backend tests; live add on `INC-2026-000001` |
| Merged timeline (audit + associated alerts + linked response actions) | **PASS** | Backend tests + live detail (12 events incl. evidence/note edits) |
| IP investigation from observed telemetry | **PASS** | Backend tests; live lookup for `192.168.137.32` (private, 12 alerts, 1 incident) |
| Threat indicators CRUD + validation (IP/domain/URL/hash) | **PASS** | Backend tests; live create/delete |
| Telemetry sync (`sync-from-alerts`, ≥3 events/30d, idempotent upsert) | **PASS** | Backend tests; live sync created 2 indicators |
| Response history on incident detail (`incident_id` filter on response actions) | **PASS** | Live detail render |
| RBAC enforcement | **PASS** | Backend tests (viewer read-only threat intel, operator notes, analyst assignment rules unchanged) |
| Audit logging | **PASS** | Events asserted in tests (`incident.evidence_*`, `incident.note_edited`, `threat_indicator.*`, sync) |
| No external TI / no lab data exfiltration | **PASS** | No provider code exists; sync reads only local `alerts` |

## Frontend pages and components

- `/incidents` — destination-IP filter, contained/false-positive/informational
  options, progress bars, updated statistics notes.
- `/incidents/[id]` — progress field, evidence panel (add/delete), note kinds
  + edit buttons, response-history section, merged timeline.
- `/ip-investigation` (new) — address lookup with classification, counts,
  category bars, recent alerts, related incidents, response actions and
  firewall-block status. Explicitly does not block anything.
- `/threat-intel` (new) — indicator table with filters, create form,
  confidence editing, delete, and sync-from-alerts.
- Shared: `EvidenceForm`, `EvidenceDeleteButton`, `EditNoteButton`
  (`incident-panels.tsx`), `ThreatCreateForm`/`ThreatSyncButton`/
  `ThreatRowActions` (`threat-panels.tsx`), BFF proxies extended
  (`incident-proxy`, new `threat-proxy`).

## Backend API changes

New: `GET /api/investigation/ip`, `GET/POST /api/threat-intel/indicators`,
`POST /api/threat-intel/sync-from-alerts`, `PUT/DELETE /api/threat-intel/indicators/{id}`,
`POST/GET /api/incidents/{id}/evidence`, `DELETE .../evidence/{evidence_id}`,
`PUT /api/incidents/{id}/notes/{note_id}`. Modified (additive):
incident list `destination_ip` filter, incident statistics
`contained`/`false_positive`/`informational` counts, response actions
`incident_id` filter, alerts `category` filter (Phase 10).

## Database schema changes

Migration `f8b3d9e2c6a4` (from `e9a2f7c5d8b1`): expands incident
severity/status checks (`informational`, `contained`, `false_positive`;
`open` retained), adds `incident_notes.kind`, creates `incident_evidence`
(unique incident+kind+reference) and `threat_indicators` (unique
kind+value). Applied to `_test` by the suite and to the dev DB with approval
(`f8b3d9e2c6a4 (head)`; alert/incident counts unchanged by the migration).

## Tests executed

- Backend full suite vs PostgreSQL `_test`: **175 passed** (174 in the full
  run plus the schema-count fix rerun green; 6 new Phase 11 tests + updated
  Phase 6 expectations). Note: the full run surfaced one expected-tables
  assertion that was fixed and rerun individually — reported honestly here.
- Frontend: `npm run lint` ✅, `npm run typecheck` ✅, `npm run build` ✅
  (29 routes incl. `/ip-investigation`, `/threat-intel`).
- Secret scan: clean. No real firewall change performed.

## Live verification (development DB)

Migration applied with approval. Via the BFF admin session:

- IP investigation for `192.168.137.32`: classification `private`, 12 alerts,
  1 incident — computed solely from stored telemetry.
- On `INC-2026-000001`: evidence `log_ref` added (201), finding note created
  (201) and edited by its author (200); detail shows 1 evidence, 2 notes,
  12 merged timeline events (incl. `evidence_added`, `note_edited`).
- Threat intel: sync-from-alerts created 2 indicators; manual domain
  indicator created (201) and deleted (200).
- Pages `/ip-investigation`, `/threat-intel`, incident detail and list all
  rendered 200 with the new sections.
- Also verified during this run: the Ubuntu host moved to `192.168.1.9`
  (Windows `192.168.1.7`); host-key fingerprint matches the previously
  trusted VM key, backend `.env` updated (`UBUNTU_SSH_HOST`, JSON-array
  `PROTECTED_IPS` with both management addresses), and key-auth helper
  status succeeded at the new address. No firewall rule was changed.

## Known limitations

- Investigation never executes responses; blocking still goes exclusively
  through Firewall/Response pages and Phase 9 gates.
- Threat intelligence is local/manual only — no external providers (by design).
- Evidence is metadata references only (no file uploads, per spec).
- Timeline merge loads an incident's audit/alert/response rows in memory
  (bounded by the incident scope; fine at lab scale).
- Incident `open` status retained alongside Phase 11 statuses for
  backward compatibility; the canonical analyst flow is
  new → investigating → contained → resolved/closed (or false_positive).
