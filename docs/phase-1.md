# Phase 1 Checklist

## Delivered

- [x] Windows environment inspected
- [x] Project structure and repository ignores
- [x] FastAPI application factory and versioned `/api` router
- [x] Pydantic Settings environment configuration
- [x] Secret-aware database URL configuration
- [x] Allow-listed CORS configuration
- [x] Centralized logging with request IDs
- [x] Consistent error envelope
- [x] SQLAlchemy 2.x engine, session dependency and declarative base
- [x] `GET /api/system/health` with API/PostgreSQL component status
- [x] Swagger UI (`/docs`), ReDoc (`/redoc`) and OpenAPI schema
- [x] Backend automated tests
- [x] Next.js 16 App Router, TypeScript, Tailwind CSS and ESLint
- [x] Login placeholder
- [x] Responsive SOC dashboard shell with sidebar and header
- [x] Routes for Overview, Alerts, Incidents, Firewall, Policies, Reports, Audit Logs,
      System Health and Settings
- [x] Server-side FastAPI health client
- [x] Environment templates and security documentation

## Intentionally not delivered

- Wazuh Manager API integration
- Wazuh Indexer API integration
- Authentication / authorization
- SSH connectivity or firewall command execution
- Automated response actions
- Alert ingestion, incident persistence, policy engine and reporting data

These are later-phase features. Placeholder pages do not claim that functionality is active.

## Manual configuration remaining

- Create the `air_system` PostgreSQL database and `air_user` role.
- Place the real database password in `backend/.env` (ignored by Git).
- Start both applications and confirm the health endpoint reports the database as connected.
- Later, add a production secret-management approach and Alembic migrations.
