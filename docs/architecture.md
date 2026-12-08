# Architecture

## Scope of Phase 1

Phase 1 establishes the Windows-hosted SOC control plane:

- A FastAPI application with configuration, logging, error handling and a health endpoint.
- A Next.js dashboard foundation that talks to FastAPI over REST.
- PostgreSQL connection configuration using SQLAlchemy 2.x.
- Documentation and repository rules for later phases.

No Wazuh integration, authentication, SSH execution, firewall mutation or automated response
is present in Phase 1.

## Logical architecture

```text
┌──────────────────────────── Windows 11 host ────────────────────────────┐
│                                                                          │
│  Browser                                                                 │
│     │ HTTPS/HTTP (development)                                            │
│     ▼                                                                    │
│  Next.js + TypeScript + Tailwind                                         │
│     │ REST only                                                          │
│     ▼                                                                    │
│  FastAPI (/api) ────────────────► PostgreSQL 18                          │
│     │                                                                    │
│     ├── (Phase 2+) Wazuh Server API :55000                               │
│     ├── (Phase 2+) Wazuh Indexer API :9200                               │
│     └── (Phase 3+) restricted SSH firewall helper                        │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
                              │ restricted network
                              ▼
┌──────────────────────── Ubuntu Server VM ────────────────────────────────┐
│ Wazuh Manager / Indexer / Dashboard · Suricata · Nginx · UFW · SSH       │
└──────────────────────────────────────────────────────────────────────────┘
                              ▲
                              │ simulated attacks
┌──────────────────────── Kali Linux VM ───────────────────────────────────┐
└──────────────────────────────────────────────────────────────────────────┘
```

## Component responsibilities

| Component | Responsibility | Must not |
|---|---|---|
| Next.js | SOC UI, navigation, presentation, calls FastAPI REST endpoints | Hold infrastructure credentials; call Wazuh/PostgreSQL/SSH directly |
| FastAPI | API boundary, validation, orchestration, integration and response policy | Expose secrets or arbitrary infrastructure access |
| PostgreSQL | Durable platform data: alerts, incidents, policies, audit records | Be reachable directly from the browser |
| Wazuh | Security telemetry, alerts, agents and indices | Be queried directly by the frontend |
| Ubuntu helper | Narrow, allow-listed firewall operations | Accept arbitrary shell commands or broad sudo rights |
| Kali VM | Controlled attack simulation | Be part of the production control path |

## Backend layering

```text
app/main.py                 FastAPI app factory, middleware, routers, exception handlers
app/core/                   Settings, logging, middleware, application errors
app/api/routes/             HTTP route handlers (thin)
app/schemas/                Pydantic request/response models
app/services/               Business logic and orchestration
app/integrations/           External clients (Wazuh, SSH helper) added in later phases
app/models/                 SQLAlchemy ORM models
app/db/                     Engine, sessions and declarative base
app/utils/                  Small shared helpers
```

Route handlers should not contain integration-specific protocol details. External systems
belong behind typed clients in `app/integrations/` and service functions.

## API conventions

- Base prefix: `/api`
- Current endpoint: `GET /api/system/health`
- Documentation: `/docs` (Swagger UI) and `/redoc`
- Errors use a consistent envelope:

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

Every response carries `X-Request-ID`; clients may supply one for correlation.

## Health endpoint semantics

`GET /api/system/health` is a lightweight liveness/status endpoint. It returns HTTP 200 when
the API process is available. The `status` field is `degraded` when PostgreSQL cannot be
reached. Component details never include credentials or raw database errors.

A separate readiness endpoint and dependency-specific health checks can be added when the
integration phases introduce those dependencies.

## Data and security direction

- Use SQLAlchemy 2.x sessions with `pool_pre_ping` and bounded connection pools.
- Use Alembic for schema migrations before models are introduced.
- Keep database, Wazuh and SSH credentials server-side only.
- Use allow-listed CORS origins.
- Enforce authentication before exposing operational endpoints in a later phase.
- Audit every future firewall or automated-response action.
