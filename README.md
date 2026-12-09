# Automated Incident Response System

A Final Year Project SOC management platform for **network and web security monitoring**.
Windows hosts the control plane; an Ubuntu Server VM runs Wazuh, Suricata, Nginx, UFW and
SSH; a Kali Linux VM provides controlled attack simulation.

> **Phase 13 status:** Phases 3–12 plus the Notification Center — persisted in-app notifications
> generated from real alert/incident/response/system events with idempotent dedupe and storm
> caps, per-user server-side preferences, a polling header bell with toasts, a full
> `/notifications` page, and optional administrator-configured email (disabled by default).
> Notification failures never break ingestion, and opening a notification never executes a
> response.
>
> Phase 13 is verified by backend tests, frontend lint/typecheck/build and a live smoke test.
> See [`docs/phase-13-verification-report.md`](docs/phase-13-verification-report.md),
> [`docs/automated-response-workflow.md`](docs/automated-response-workflow.md) and
> [`docs/frontend-guide.md`](docs/frontend-guide.md).

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.14, FastAPI, Pydantic Settings, SQLAlchemy 2.x, psycopg 3 |
| Auth | PyJWT (HS256), pwdlib Argon2, FastAPI dependencies |
| Migrations | Alembic |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, ESLint |
| Database | PostgreSQL 18.3 |
| Security infrastructure | Wazuh, Suricata, Nginx, UFW and SSH on Ubuntu Server |
| Attack simulation | Kali Linux |

Docker is not used.

## Architecture at a glance

```text
Browser
  │
  ▼
Next.js SOC console (Windows)
  │  REST only · JWT held server-side in an HttpOnly cookie
  ▼
FastAPI control plane (Windows) ──► PostgreSQL (Windows)
  │
  ├── Wazuh Manager API :55000        (Phase 4 · read-only)
  ├── Wazuh Indexer API :9200         (Phase 5 · alert ingestion)
  └── Restricted SSH firewall helper  (later phase)
            │
            ▼
      Ubuntu Server VM
  Wazuh · Suricata · Nginx · UFW
            ▲
            │ controlled simulation
      Kali Linux VM
```

The frontend never receives Wazuh, SSH, PostgreSQL or JWT signing credentials and never
calls those services directly. See [`docs/architecture.md`](docs/architecture.md) and
[`docs/authentication-and-rbac.md`](docs/authentication-and-rbac.md).

## Project structure

```text
automated-incident-response/
├── backend/
│   ├── app/
│   │   ├── api/routes/        # versioned HTTP endpoints
│   │   ├── api/dependencies/  # authentication and permission guards
│   │   ├── cli/               # initial-admin setup command
│   │   ├── core/              # settings, logging, middleware, errors, security
│   │   ├── db/                # engine, sessions, base, role seeding
│   │   ├── integrations/      # Wazuh Manager/Indexer clients (Phase 4)
│   │   ├── models/            # SQLAlchemy 2.x domain models
│   │   ├── schemas/           # Pydantic v2 contracts
│   │   ├── services/          # application logic incl. alert_ingestion/ (Phase 5)
│   │   ├── utils/             # shared helpers
│   │   └── main.py            # FastAPI entry point
│   ├── alembic/               # migration environment and versions
│   ├── tests/
│   ├── alembic.ini
│   ├── .env.example
│   ├── .gitignore
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/               # App Router pages and dashboard shell
│   │   ├── components/        # reusable SOC UI components
│   │   ├── hooks/             # reusable client hooks
│   │   ├── lib/               # API client and helpers
│   │   ├── services/          # typed frontend service functions
│   │   └── types/
│   ├── public/
│   ├── .env.example
│   └── .gitignore
├── ubuntu/                    # restricted helper documentation (later phases)
├── docs/
│   ├── architecture.md
│   ├── authentication-and-rbac.md
│   ├── database-architecture.md
│   ├── database-setup.md
│   ├── development.md
│   ├── phase-1.md
│   ├── wazuh-integration.md
│   ├── alert-ingestion-and-normalization.md
│   ├── incident-management.md
│   ├── policy-engine.md
│   ├── ubuntu-firewall-integration.md
│   ├── automated-response-workflow.md
│   ├── response-policy-guide.md
│   ├── api-documentation.md
│   ├── testing-plan.md
│   ├── phase-9-verification-report.md
│   ├── frontend-guide.md
│   ├── phase-10-verification-report.md
│   ├── phase-11-verification-report.md
│   ├── phase-12-verification-report.md
│   └── phase-13-verification-report.md
├── AGENTS.md
└── README.md
```

Empty placeholder folders are not tracked. The current `frontend/src/hooks/` contains the
shared `useDisclosure` hook used by the responsive dashboard shell.

## Quick start

### 1. PostgreSQL

Create the `automated_incident_response` database and dedicated `air_user` role, then set
`DATABASE_URL` in `backend/.env`. Full commands and safety notes are in
[`docs/database-setup.md`](docs/database-setup.md).

```sql
CREATE ROLE air_user LOGIN PASSWORD '<STRONG_APP_PASSWORD>'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE DATABASE automated_incident_response OWNER air_user ENCODING 'UTF8';
REVOKE ALL ON DATABASE automated_incident_response FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE automated_incident_response TO air_user;
```

### 2. Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
Copy-Item .env.example .env
# Edit .env and set DATABASE_URL with your local app database password.
# Generate a local JWT secret and set JWT_SECRET_KEY:
python -c "import secrets; print(secrets.token_urlsafe(64))"
python -m alembic upgrade head
python -m app.db.init_db          # optional reference roles
python -m app.cli.create_admin    # create the first administrator (prompts securely)
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: <http://127.0.0.1:8000/api/system/health>
- Database health: <http://127.0.0.1:8000/api/system/database-health>
- Swagger: <http://127.0.0.1:8000/docs>

The backend will not start without a real `JWT_SECRET_KEY` (minimum 32 characters; the
example placeholder is rejected). The initial-admin command refuses to run once any
administrator exists and never echoes or logs the password.

If PostgreSQL is not configured yet, the API still starts and reports `degraded`; the
database component is `unavailable` and `/api/system/database-health` returns a safe `503`.

The Wazuh integration stays disabled until `WAZUH_MANAGER_URL` and `WAZUH_INDEXER_URL` (plus
their backend-only credentials) are set in `backend/.env`. Certificates are verified by
default; install the Wazuh CA in the Windows trust store or set `WAZUH_CA_BUNDLE` to a PEM
file. Note that stock Wazuh certificates only name `localhost` / `127.0.0.1`, so either
regenerate them with the VM's address in the SANs or reach Wazuh through an SSH tunnel. See
[`docs/wazuh-integration.md`](docs/wazuh-integration.md) for the tunnel setup and the
Windows→Ubuntu connectivity checks. Leave `WAZUH_SYNC_ENABLED=false` unless running a single
API worker.

### 3. Frontend

```powershell
cd frontend
Copy-Item .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. You are redirected to the real sign-in page. Use the
administrator account created by the backend CLI. The console talks to FastAPI through a
server-side BFF: the JWT stays in an HttpOnly cookie and is never written to browser
storage. Dashboard routes are protected and navigation is filtered by role.

### 4. Tests and quality checks

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
npm run lint
npm run typecheck
npm run build
```

PostgreSQL integration tests are skipped unless `TEST_DATABASE_URL` points at a disposable
database whose name ends in `_test`. See
[`docs/database-setup.md`](docs/database-setup.md#6-run-postgresql-integration-tests).

## Backend API

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/system/health` | Public | API liveness + PostgreSQL connectivity |
| GET | `/api/system/database-health` | Public | Connected status and database name, or safe `503` |
| POST | `/api/auth/login` | Public | Username or email + password; sets HttpOnly cookie |
| GET | `/api/auth/me` | Authenticated | Current user, roles and permissions |
| POST | `/api/auth/change-password` | Authenticated | Change own password; invalidates older tokens |
| POST | `/api/auth/logout` | Authenticated | Clear session cookies and audit logout |
| GET | `/api/users` | Admin | List users |
| GET | `/api/users/{user_id}` | Admin | Read one user |
| POST | `/api/users` | Admin | Create a user |
| PUT | `/api/users/{user_id}` | Admin | Update username or email |
| PATCH | `/api/users/{user_id}/status` | Admin | Activate or deactivate a user |
| PATCH | `/api/users/{user_id}/roles` | Admin | Replace a user's roles |
| GET | `/api/integrations/wazuh/health` | `wazuh:read` | Manager + Indexer connectivity and index availability |
| GET | `/api/integrations/wazuh/manager` | `wazuh:read` | Wazuh Manager information |
| GET | `/api/integrations/wazuh/agents` | `wazuh:read` | Paginated agent list |
| GET | `/api/integrations/wazuh/agents/{agent_id}` | `wazuh:read` | One numeric Wazuh agent |
| GET | `/api/integrations/wazuh/alerts` | `wazuh:read` | Alert search over the configured index pattern |
| GET | `/api/integrations/wazuh/alerts/{alert_id}` | `wazuh:read` | One alert with its original JSON |
| POST | `/api/integrations/wazuh/sync` | `wazuh:sync` | Insert new normalized alerts (Admin/Operator) |
| GET | `/docs` | Public | Swagger UI |
| GET | `/redoc` | Public | ReDoc |
| GET | `/openapi.json` | Public | OpenAPI schema |

`401` means the request is unauthenticated or the token is invalid/expired. `403` means the
user is authenticated but lacks the required permission. Role checks are always performed
against roles loaded from PostgreSQL, never against client-supplied values.

Successful login (the token is also set as an HttpOnly cookie):

```json
{
  "access_token": "<redacted>",
  "token_type": "bearer",
  "expires_in": 900,
  "user": {
    "id": "…",
    "username": "admin",
    "email": "admin@example.com",
    "is_active": true,
    "roles": [{ "name": "administrator" }],
    "permissions": ["users:read", "…"],
    "last_login_at": "2026-12-09T10:00:00Z"
  }
}
```

Errors share one envelope with a request correlation ID:

```json
{
  "error": {
    "code": "http_error",
    "message": "Not Found",
    "details": null,
    "request_id": "9fb5c5366a6a4d5eb4e4d3c7d0bfd8a3"
  }
}
```

Every response includes `X-Request-ID`; callers may supply their own validated ID.

## Database schema

Phase 2 defines eleven application tables:

| Table | Purpose |
|---|---|
| `users`, `roles`, `user_roles` | Analyst identities and future RBAC |
| `alerts` | Normalized Wazuh/Suricata/Nginx detections with original JSON |
| `incidents`, `incident_alerts` | Investigations linked to one or more alerts |
| `blocked_ips` | Historical block records with at most one active row per IP |
| `response_actions` | Request/result audit log for future firewall actions |
| `policies` | Declarative thresholds for the future policy engine |
| `audit_logs` | Append-oriented security operation history |
| `system_status` | Latest component health states |

Highlights:

- UUID primary keys and timezone-aware UTC timestamps.
- PostgreSQL `INET` for addresses and `JSONB` for raw payloads/details.
- Named check constraints and targeted indexes, including a GIN index for alert JSON.
- Duplicate prevention for Wazuh alert IDs and active IP blocks.
- `SET NULL`/`RESTRICT` foreign keys preserve audit and response history; no cascade deletes
  incidents, alerts, audit logs or response actions through user deletion.
- Phase 3 adds nullable `users.last_login_at` and `users.password_changed_at` columns and
  case-insensitive unique indexes on `lower(username)` and `lower(email)`.

```powershell
cd backend
python -m alembic current   # b7c1e4f2a9d0 (head)
python -m alembic check     # no new upgrade operations
```

See [`docs/database-architecture.md`](docs/database-architecture.md) for every column,
relationship and deletion rule.

## Configuration and security

- Copy the examples only. Real `.env` files are ignored by Git.
- `DATABASE_URL` must use `postgresql+psycopg://` and a dedicated least-privilege user; the
  `postgres` superuser is rejected.
- `JWT_SECRET_KEY` is required, must be at least 32 characters, and is rejected if it still
  contains the example placeholder. Generate it locally and never commit it.
- Passwords are hashed with Argon2. Password policy is 12+ characters with upper, lower,
  digit and special characters. Hashes, tokens and passwords are never returned, logged or
  written to audit details.
- Access tokens are HS256, short-lived and verified for signature, expiry, issuer and
  subject. Identity and roles are reloaded from PostgreSQL on every request.
- CORS is restricted to configured origins and credentials are allow-listed explicitly.
- Browser sessions use an HttpOnly, `SameSite=Lax` cookie; unsafe cookie-authenticated
  requests require a matching `X-CSRF-Token` double-submit header. No tokens are stored in
  `localStorage` or `sessionStorage`.
- Database URLs use `SecretStr`; health responses never disclose connection details, SQL or
  driver errors.
- No keys, passwords, tokens, host-specific secrets or private keys belong in this repo.
- Wazuh credentials are held only by FastAPI. URLs must be absolute `http(s)` origins;
  certificates are verified by default and production rejects `WAZUH_SSL_VERIFY=false` or
  non-HTTPS Wazuh URLs. Alert queries are restricted to the configured
  `WAZUH_INDEXER_ALERTS_INDEX` pattern and built as structured DSL, never string-concatenated.
- Wazuh sync deduplicates on `wazuh_alert_id`, preserves the original JSON and never deletes
  or overwrites existing alerts. A per-process lock rejects overlapping syncs (`409`).
- Development servers bind to loopback. `AUTH_COOKIE_SECURE=true` is required in production.

## Phase 3–13 scope

Phase 3 delivered: JWT authentication with Argon2 hashing, configurable token expiry, RBAC
for Administrator/Analyst/Operator (plus the legacy Viewer role), reusable FastAPI guards
(`get_current_user`, `require_authenticated_user`, `require_roles`, `require_permissions`),
administrator user-management endpoints, audit logging of login/password/user/role events,
an initial-admin CLI, a protected Next.js login flow with role-aware navigation, a new
Alembic migration and expanded tests.

Phase 4 delivered: backend-only Wazuh Manager and Indexer clients (TLS verification, bounded
retries, safe error categories), `wazuh:read` / `wazuh:sync` permissions, health/manager/agent
/alert endpoints, normalized alert synchronization with dedupe and raw-JSON preservation, an
opt-in single-process background scheduler, a protected Next.js Wazuh monitoring page, and
mocked-API + PostgreSQL-backed tests.

Phase 5 delivered: a reusable ingestion pipeline (`app/services/alert_ingestion/`) that fetches
paged documents from the existing Indexer client, validates and normalizes them (generic Wazuh,
Suricata and Nginx field mappings, IPv4/IPv6 and port validation, UTC timestamps), deduplicates
by stable document ID with a documented fingerprint fallback, inserts per-batch into the existing
`alerts` table with the raw JSON preserved, and persists run statistics in `system_status`.
Stored alerts are exposed via `GET /api/alerts` (+ detail), `POST /api/alerts/ingest` and
`GET /api/alerts/ingestion/status` under the existing RBAC permissions; the Phase 4 sync endpoint
now runs the same pipeline. The Next.js `/alerts` page shows summary cards, filters, a paginated
table, alert detail with raw JSON, and ingestion status. See
[`docs/alert-ingestion-and-normalization.md`](docs/alert-ingestion-and-normalization.md).

Phase 6 delivered: incident CRUD/list/statistics APIs under the existing RBAC permissions
(Analyst create/update/assign, Operator read + operational notes, Viewer read), creation from
one or more stored alerts with an optional documented rule-level severity suggestion that never
overwrites manual severity, a validated lifecycle (summary required to resolve, admin-only
reopen of closed incidents), sequence-generated incident numbers (`INC-<year>-<seq>`),
alert association/removal that preserves alert records and maintains first/last seen,
assignment validation (active Analyst/Operator/Admin only), append-only investigation notes,
and a chronological timeline backed by the existing audit log — plus the Next.js Incidents
list/detail workspace. See [`docs/incident-management.md`](docs/incident-management.md).

Phase 7 delivered: the decision-only policy engine — policy CRUD/enable/disable/soft-delete with
versioning and audit history (admin manages; Analyst/Operator read), a safe declarative
condition system, deterministic priority-ordered evaluation with exclusions, thresholds,
cooldowns, an explicit conflict rule (same-priority conflicting actions → `NO_ACTION`), IP
safety suppression for protected/invalid/missing targets, explainable dry-run decisions stored
as `policy_evaluation` response actions (including `REQUIRE_APPROVAL` → approve/reject, still
never executed), evaluation listing/detail APIs, optional auto-evaluation of newly ingested
alerts (`POLICY_AUTO_EVALUATION_ENABLED`), and the Next.js Policies workspace. See
[`docs/policy-engine.md`](docs/policy-engine.md).

Phase 8 delivered: secure SSH integration (Paramiko, key-only auth, strict known-hosts
verification, timeouts) to the verified restricted helper
(`/usr/local/sbin/ir-ufw-helper`, JSON stdin/stdout, `status|block|unblock` only), health/status/
rules/blocked-IP/action endpoints under `firewall:read`/`firewall:execute` RBAC, manual
block/unblock with strict IP validation, protected-IP/CIDR refusal, meaningful-reason
requirement, idempotency, post-change UFW verification, dual dry-run switches (backend +
helper) defaulting to simulation, `BlockedIP`/`ResponseAction`/audit recording, and the Next.js
Firewall workspace. No migration was needed (existing models suffice) and no automatic
incident-triggered response exists yet. See [`docs/ubuntu-firewall-integration.md`](docs/ubuntu-firewall-integration.md).

Phase 9 delivered: the automated response engine on top of Phases 5/7/8 — persisted response
modes (always starting at `dry_run`; `auto_block` only via explicit administrator action and
still subject to policy approvals, protected-IP checks and both Phase 8 dry-run env/helper
gates), approve/reject execution orchestration, temporary blocks with per-policy/default
durations, a scheduler-driven verified expiration sweep with retry backoff, `/api/response/*`
status/config/actions/expiring-blocks endpoints, and complete audit history. See
[`docs/automated-response-workflow.md`](docs/automated-response-workflow.md) and
[`docs/response-policy-guide.md`](docs/response-policy-guide.md).

Phase 10 delivered: the modern colorful SOC dashboard — token-based dark/light design system
(midnight navy, blue/violet/cyan gradients), collapsible sidebar + mobile drawer, header global
search/notifications/theme/profile menu, Recharts Overview (range-filtered time series,
severity/category/incident/response charts) and Reports (CSV export from live data, print/PDF),
Response Center with mode banner + admin mode controls and pending approvals, Response History
with result filters, a real Audit Logs page, honest System Health service probes, Settings with
profile/theme/notification preferences, an alerts category filter and detail drawer — backed by
two additive read-only endpoints (`GET /api/dashboard/overview`, `GET /api/audit-logs`). No
mock/demo data is used anywhere. See `docs/frontend-guide.md`.

Phase 11 delivered: investigation workspace upgrades on the Phase 6 incident system — lifecycle
extended with `contained` and explanation-required `false_positive` (admin-only reopen), an
`informational` severity tier, investigation-progress tracking, destination-IP filtering,
note kinds (`note`/`finding`/`false_positive`) with author/admin editing, validated evidence
references (`incident_evidence`), a merged audit+alert+response timeline, IP investigation from
observed telemetry (`GET /api/investigation/ip`), and locally managed threat indicators
(`incident_evidence`/`threat_indicators` via migration `f8b3d9e2c6a4`) with telemetry sync —
no external intelligence services, no firewall execution from investigation pages. See
`docs/phase-11-verification-report.md`.

Phase 12 delivered: SOC Reports & Security Analytics — range-synchronized KPI cards (alerts by
severity, incidents by status incl. false positives, response outcomes, firewall blocks),
alert/incident/response trend charts, attack-category and severity distributions,
backend-generated CSV (formula-injection-safe, 1,000-row cap) and PDF (ReportLab) exports for
seven report types, audit-backed report history, and custom-range/severity/category filters
(max 90 days). See `docs/phase-12-verification-report.md`.

Phase 13 delivered: Notification Center — persisted per-user in-app notifications from real
events (critical/high/repeated alerts, incident lifecycle, response approvals/executions/
failures/expiry, verified ingestion failures), idempotent dedupe with storm caps, per-user
server-side preferences with optional SMTP email (disabled by default, admin-configured),
a polling header bell with toasts, and the `/notifications` page (migration `d4a6b8c3e5f7`).
See `docs/phase-13-verification-report.md`.

Not delivered: automated incident creation/correlation and Docker. Phase 5
adds one additive Alembic migration (`a1c5e7f9b2d4`) with optional nullable source-specific
columns on `alerts`; Phase 6 adds `c6e8b3d5a729` (incident number sequence/columns, lifecycle
status constraint and the append-only `incident_notes` table); Phase 7 adds `d7f1a9c3b508`
(policy conditions/priority/versioning, decision-record fields on `response_actions`); Phase 8
adds no migration; Phase 9 adds `e9a2f7c5d8b1` (approval/expiry fields, policy block duration,
executing/unblock-pending statuses); Phase 11 adds `f8b3d9e2c6a4` (evidence/threat-indicator
tables, note kind, lifecycle/severity check expansions); Phase 12 adds no migration; Phase 13
adds `d4a6b8c3e5f7` (`notifications` + `notification_preferences`, dedupe unique constraint and
recipient indexes). No existing
alert rows are modified or deleted.

## Manual remaining setup

1. Create the `automated_incident_response` database and `air_user` role (see
   [`docs/database-setup.md`](docs/database-setup.md)).
2. Set `DATABASE_URL` and a generated `JWT_SECRET_KEY` in `backend/.env`.
3. Run `python -m alembic upgrade head` to apply the Phase 2, Phase 3, Phase 5–7 and Phase 9
   migrations (all additive; approve the development-database upgrade explicitly — the test
   suite applies migrations to the disposable `_test` database automatically). Phase 8 adds no
   migration. The response engine starts in `dry_run`; enable `auto_block` only via the admin
   API after reviewing dry-run decisions (see `docs/automated-response-workflow.md`).
4. Run `python -m app.cli.create_admin` to create the first administrator.
5. Restart the backend and confirm `/api/system/database-health` reports `connected`.
6. Set the `WAZUH_*` variables in `backend/.env`, install/point to the Wazuh CA, and run the
   Windows→Ubuntu connectivity checks in [`docs/wazuh-integration.md`](docs/wazuh-integration.md).
7. Confirm `/api/integrations/wazuh/health` reports `ok`, then optionally test manual ingestion
   with `POST /api/alerts/ingest` (Administrator/Operator) and check
   `GET /api/alerts/ingestion/status`. Ingestion instructions, scheduling variables and error
   handling are documented in
   [`docs/alert-ingestion-and-normalization.md`](docs/alert-ingestion-and-normalization.md).
8. Optionally create a disposable `_test` database for integration tests.

## Documentation

- [Architecture and trust boundaries](docs/architecture.md)
- [Authentication and RBAC](docs/authentication-and-rbac.md)
- [Database architecture and relationships](docs/database-architecture.md)
- [PostgreSQL setup and migrations](docs/database-setup.md)
- [Local development](docs/development.md)
- [Phase 1 checklist](docs/phase-1.md)
- [Wazuh integration and connectivity checks](docs/wazuh-integration.md)
- [Alert ingestion and normalization](docs/alert-ingestion-and-normalization.md)
- [Incident management](docs/incident-management.md)
- [Policy engine (decision-only)](docs/policy-engine.md)
- [Ubuntu SSH firewall integration](docs/ubuntu-firewall-integration.md)
- [Automated response workflow](docs/automated-response-workflow.md)
- [Response policy guide](docs/response-policy-guide.md)
- [API documentation](docs/api-documentation.md)
- [Testing plan](docs/testing-plan.md)
- [Phase 9 verification report](docs/phase-9-verification-report.md)
- [Frontend guide](docs/frontend-guide.md)
- [Phase 10 verification report](docs/phase-10-verification-report.md)
- [Phase 11 verification report](docs/phase-11-verification-report.md)
- [Phase 12 verification report](docs/phase-12-verification-report.md)
- [Phase 13 verification report](docs/phase-13-verification-report.md)
- [Agent/coding rules](AGENTS.md)
