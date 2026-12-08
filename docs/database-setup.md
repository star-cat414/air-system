# PostgreSQL Setup

Phase 1 ships the SQLAlchemy/psycopg configuration but does not create database
credentials automatically. A local PostgreSQL 18.3 service is expected on
`localhost:5432`.

## Current Windows environment

- PostgreSQL 18.3 service: `postgresql-x64-18`
- Binaries: `C:\Program Files\PostgreSQL\18\bin`
- Authentication: `scram-sha-256`
- Port: `5432`

The PostgreSQL `bin` directory is not on `PATH`; invoke `psql.exe` with its full path or add
it to the user `PATH` manually.

## 1. Create the least-privilege database and user

Run the following from an elevated/normal PowerShell terminal. `psql` will prompt for the
existing PostgreSQL superuser password. Choose a strong, unique application password; do not
reuse the superuser password.

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -h localhost -U postgres -d postgres
```

Then run, replacing `<STRONG_APP_PASSWORD>` locally:

```sql
CREATE ROLE air_user LOGIN PASSWORD '<STRONG_APP_PASSWORD>';
CREATE DATABASE air_system OWNER air_user ENCODING 'UTF8';
REVOKE ALL ON DATABASE air_system FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE air_system TO air_user;
```

Exit with `\q`.

Do not save the real password in this repository, documentation, shell history, or source
control.

## 2. Configure the backend

From `backend/`:

```powershell
Copy-Item .env.example .env
```

Edit `backend/.env` and set the percent-encoded/URL-safe application password:

```dotenv
DATABASE_URL=postgresql+psycopg://air_user:<APP_PASSWORD>@localhost:5432/air_system
```

If the password contains URL-reserved characters such as `@`, `:`, `/`, `?`, `#` or `%`,
percent-encode them in the URL.

Confirm that Git ignores the file:

```powershell
git check-ignore backend/.env
```

## 3. Verify through the API

Start FastAPI and request the health endpoint:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/system/health | ConvertTo-Json -Depth 5
```

A successful connection reports:

```json
{
  "status": "ok",
  "components": {
    "api": { "status": "ok" },
    "database": { "status": "ok", "latency_ms": 1.2 }
  }
}
```

If the database is unreachable, the API still starts and reports `"status": "degraded"` with
`"database": { "status": "unavailable" }`. Check the `DATABASE_URL`, PostgreSQL service state,
and authentication without exposing the password in logs.

## 4. Later: migrations

No ORM models or migrations exist in Phase 1. Add Alembic before the first persistent domain
model so schema changes are versioned and repeatable. Do not use `Base.metadata.create_all()`
as the production migration strategy.
