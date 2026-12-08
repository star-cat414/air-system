# Automated Incident Response System

A Final Year Project SOC management platform for **network and web security monitoring**.
Windows hosts the control plane; an Ubuntu Server VM runs Wazuh, Suricata, Nginx, UFW and
SSH; a Kali Linux VM provides controlled attack simulation.

> **Phase 1 status:** project foundation only. Wazuh integration, authentication, firewall
> execution and automated response are intentionally not implemented yet. The UI labels
> those capabilities honestly as future phases.

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.14, FastAPI, Pydantic Settings, SQLAlchemy 2.x, psycopg 3 |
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
  │  REST only
  ▼
FastAPI control plane (Windows) ──► PostgreSQL (Windows)
  │
  ├── Wazuh Manager API :55000        (Phase 2)
  ├── Wazuh Indexer API :9200         (Phase 2)
  └── Restricted SSH firewall helper  (Phase 3)
            │
            ▼
      Ubuntu Server VM
  Wazuh · Suricata · Nginx · UFW
            ▲
            │ controlled simulation
      Kali Linux VM
```

The frontend never receives Wazuh, SSH or PostgreSQL credentials and never calls those
services directly. See [`docs/architecture.md`](docs/architecture.md).

## Project structure

```text
automated-incident-response/
├── backend/
│   ├── app/
│   │   ├── api/routes/        # versioned HTTP endpoints
│   │   ├── core/              # settings, logging, middleware, errors
│   │   ├── db/                # engine, sessions, declarative base
│   │   ├── integrations/      # external clients (later phases)
│   │   ├── models/            # SQLAlchemy models
│   │   ├── schemas/           # Pydantic contracts
│   │   ├── services/          # application logic
│   │   ├── utils/             # shared helpers
│   │   └── main.py            # FastAPI entry point
│   ├── tests/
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
│   ├── database-setup.md
│   ├── development.md
│   └── phase-1.md
├── AGENTS.md
└── README.md
```

Empty placeholder folders are not tracked. The current `frontend/src/hooks/` contains the
shared `useDisclosure` hook used by the responsive dashboard shell.

## Quick start

### 1. Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
Copy-Item .env.example .env
# Edit .env and set DATABASE_URL with your local app database password.
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: <http://127.0.0.1:8000/api/system/health>
- Swagger: <http://127.0.0.1:8000/docs>

If PostgreSQL is not configured yet, the API still starts and reports `degraded`; the
database component is `unavailable`.

### 2. Frontend

```powershell
cd frontend
Copy-Item .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. The login page is a Phase 1 placeholder; use **Continue to
dashboard preview**.

### 3. Tests and quality checks

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
npm run lint
npm run typecheck
npm run build
```

## Backend API

| Method | Path | Description |
|---|---|---|
| GET | `/api/system/health` | API liveness + PostgreSQL connectivity |
| GET | `/docs` | Swagger UI |
| GET | `/redoc` | ReDoc |
| GET | `/openapi.json` | OpenAPI schema |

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

## Configuration and security

- Copy the examples only. Real `.env` files are ignored by Git.
- `DATABASE_URL` must use `postgresql+psycopg://` and a dedicated least-privilege user.
- CORS is restricted to configured origins; credentials are not exposed to the browser.
- Database URLs use `SecretStr`; health responses never disclose connection details.
- No keys, passwords, tokens, host-specific secrets or private keys belong in this repo.
- Development servers bind to loopback. Authentication is deliberately absent in Phase 1, so
  do not expose them to untrusted networks.

## Phase 1 scope

Delivered: project foundation, FastAPI configuration/logging/errors, PostgreSQL
configuration, health endpoint, Swagger, SQLAlchemy 2.x foundation, Next.js dashboard shell,
login placeholder, nine navigation routes and responsive dark SOC styling.

Not delivered: Wazuh API/Indexer clients, authentication, SSH/firewall commands, automated
response, alert/incident persistence, policy engine and reporting. See
[`docs/phase-1.md`](docs/phase-1.md).

## Manual remaining setup

1. Create the `air_system` database and `air_user` role (see
   [`docs/database-setup.md`](docs/database-setup.md)).
2. Set `DATABASE_URL` in `backend/.env`.
3. Restart the backend and confirm database status is `ok`.
4. Add Alembic when the first persistent ORM models are introduced.

## Documentation

- [Architecture and trust boundaries](docs/architecture.md)
- [PostgreSQL setup](docs/database-setup.md)
- [Local development](docs/development.md)
- [Phase 1 checklist](docs/phase-1.md)
- [Agent/coding rules](AGENTS.md)
