# Phase 12 verification report

SOC Reports & Security Analytics on top of Phases 1–11. Verified with the
full backend suite (real PostgreSQL `_test`), frontend lint/typecheck/build,
and a live export smoke test. All figures are computed from stored
PostgreSQL data — nothing is fabricated.

## Existing features inspected

- Phase 10 `/reports` page + `GET /api/dashboard/overview` (24h/7d/30d
  aggregates) already existed; Phase 12 extends rather than duplicates it
  (90-day/custom ranges, severity/category filters, incident trends
  including contained/false-positive, firewall activity, exports, history).
- Phase 11 investigation/threat-intel endpoints reused for report rows.
- Phase 8/9 firewall/response history reused for response/firewall sections.
- Identified gaps implemented additively: reports overview with custom
  ranges + severity/category filters, incident trend series, firewall
  activity aggregates, backend CSV and PDF generation, audit-backed report
  history. No existing endpoint behaviour was changed except the additive
  alerts `category` filter (Phase 10) already in place.

## Analytics features implemented

| Feature | Result | Evidence |
|---|---|---|
| KPI cards (alerts total/critical/high, incidents total/active/resolved/false-positive, responses total/succeeded/failed, active blocks) | **PASS** | Backend tests + live overview (219 alerts/7d in dev DB) |
| Alerts over time (hourly/daily, severity-stacked) | **PASS** | Backend tests; live chart render |
| Incident trends by status per bucket | **PASS** | Backend overview `incident_trends`; frontend stacked chart |
| Severity distribution incl. informational | **PASS** | Backend tests (level-0 = informational slice) |
| Attack categories from stored fields only | **PASS** | Classifier shared with dashboard; unknown → Other |
| Automated response analytics (simulated vs executed, pending) | **PASS** | Backend tests; simulated counted separately from succeeded |
| Firewall activity (created/unblocks/expired/failed, active blocks) | **PASS** | Backend tests; project-managed records only |
| Date ranges 24h/7d/30d/90d + custom ≤90d, UTC, validated | **PASS** | Backend tests (invalid/naive/>90d rejected 422) |
| Severity + category filters synchronized across KPIs/charts/exports | **PASS** | Backend tests |

## Report types supported

`overview`, `alerts`, `incidents`, `responses`, `firewall`, `threat-intel`,
`audit` — each generatable as CSV or PDF with the same period/severity/
category filters. The Reports page also shows detailed preview tables
(alerts) and the full history of generated reports.

## Backend API changes (additive)

- `GET /api/reports/overview` (`reports:read`): KPI aggregates, alert &
  incident time series, severity distribution, categories, response
  activity, firewall activity for the selected period/filters.
- `POST /api/reports/export/csv` (`reports:read`; `audit` type additionally
  requires `audit:read`): UTF-8 CSV, formula-injection escaped, 1,000-row
  cap with `X-Export-Truncated` header.
- `POST /api/reports/export/pdf` (`reports:read`): ReportLab PDF —
  title/period/creator metadata, executive summary, KPI table, findings,
  detailed tables (first 50 rows, repeated headers), limitations, page
  numbers in the footer.
- `GET /api/reports/history` (`reports:read`): generations reconstructed
  from the audit log (`report.generated` events) — no file storage, no
  filesystem paths exposed. Every export is audit-logged before download.

## Frontend pages and components

`/reports` rewritten: range pills (24h/7d/30d/90d), custom-range inputs,
severity/category selects synchronized across all cards/charts/exports,
11 KPI stat cards, trend/severity/category/incident/response charts,
firewall activity panel, generate panel (type + CSV/PDF via CSRF BFF
streaming download), report-history table, alert preview table with
loading/empty/error states. Shared Phase 10 components reused throughout.

## PDF/CSV implementation details

- CSV: `csv` module, `\r\n` rows, UTF-8, OWASP-style formula escaping
  (leading `= + - @` tab/CR prefixed with `'`), 1,000-row cap.
- PDF: ReportLab Platypus, A4, navy headers, repeat-row tables, page
  numbers, `compress=0` (structure/metadata asserted in tests because
  ReportLab 5 encodes page text streams). Dependencies: `reportlab==5.1.3`
  added to `backend/requirements.txt` (only new dependency).

## RBAC and security controls

- Overview/exports/history: `reports:read`; audit-type exports additionally
  require `audit:read` (tested: analyst 403, admin 200).
- Unauthenticated export attempts: 401; BFF export without CSRF: 403 (live).
- No secrets in exports (no credentials/tokens/passwords columns exist in
  any report dataset); filenames are server-generated
  (`air-soc-{type}-{timestamp}.csv|pdf`) — no user-controlled paths.
- Report generation performs no firewall/SSH operation.

## Database changes and migrations

**None.** Phase 12 is read-only aggregation over existing tables plus
audit-log-backed history. (Migration head remains `f8b3d9e2c6a4`.)

## Tests executed

- Backend full suite vs PostgreSQL `_test`: **178 passed** (175 pre-existing
  + 3 new Phase 12 report tests — aggregates/filters/date validation, CSV
  escaping + row limit + audit-export RBAC + history, PDF validity/structure).
- Frontend: `npm run lint` ✅ · `npm run typecheck` ✅ · `npm run build` ✅
  (29 routes incl. `/api/reports/[...path]`).
- Live smoke (dev DB): overview 200 (219 alerts/7d), CSV export 200
  (34,664 bytes, correct headers/disposition), PDF export 200 (valid
  `%PDF`, title metadata), history total 2 after exports, `/reports` page
  rendered all sections; servers stopped afterward.

## Known limitations

- Report history is audit-derived on-demand generation (no stored files),
  per the Phase 12 allowance — downloads are regenerated per request.
- CSV exports cap at 1,000 rows (signalled via header + UI message).
- PDF detailed tables show the first 50 rows; CSV carries the full capped
  dataset.
- Custom ranges are limited to 90 days; longer analysis should be chunked.
- No WebSocket streaming (unchanged from Phase 10); reports regenerate on
  filter changes/navigation.

## Manual verification instructions

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (second terminal)
cd frontend
npm run dev    # or: npm run build; npm run start
```

Sign in, open **Reports**, switch presets/custom range, change severity or
category, then generate CSV and PDF exports for each report type and confirm
they appear under Report History. Try an audit export as a non-admin
(analyst) account to confirm the 403.
