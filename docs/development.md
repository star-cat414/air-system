# Local Development

## Prerequisites

| Tool | Verified version |
|---|---|
| Windows | 11 |
| Python | 3.14.5 |
| Node.js | 22.22.2 |
| npm | 10.9.7 |
| Git | 2.53.0 |
| PostgreSQL | 18.3 |
| VS Code | 1.115.0 |

No Docker is required.

## Backend

```powershell
cd backend
python -m venv .venv                # already created in this workspace
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env         # set DATABASE_URL first
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API: <http://127.0.0.1:8000>
- Health: <http://127.0.0.1:8000/api/system/health>
- Swagger: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>

Run tests:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

## Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. The root redirects to `/login`; use **Continue to dashboard
preview** to enter the SOC shell.

The frontend calls FastAPI server-side using `AIR_API_BASE_URL`. If FastAPI is not running,
the overview health panel shows an honest “unreachable” state instead of failing the page.

Quality checks:

```powershell
npm run lint
npm run typecheck
npm run build
```

## Development notes

- Keep backend and frontend terminals separate.
- Never use the PostgreSQL superuser in `DATABASE_URL`.
- `.env` and `.env.local` are ignored. Update only `.env.example` when configuration changes.
- Phase 1 has no authentication. Do not expose the development server to untrusted networks.
- Do not enable firewall or response actions until the dedicated safety phases exist.
