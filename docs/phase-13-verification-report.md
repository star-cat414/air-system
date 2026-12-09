# Phase 13 verification report

Real-Time Notifications & Alerting System on top of Phases 1–12. Verified
with the full backend suite (real PostgreSQL `_test`), frontend
lint/typecheck/build, migration checks, and a live smoke test. No firewall
action was executed at any point.

## Existing features inspected

- Phase 10 header bell was a server-rendered summary (pending approvals +
  expiring blocks + recent response actions) and settings preferences were
  browser-local (`localStorage`) only — no backend notifications existed.
  Both were extended, not duplicated: the bell keeps its operations summary
  and now also shows the signed-in user's real notifications.
- Phase 5 ingestion (`run_ingestion`) is the single alert path (manual
  ingest, Wazuh sync, scheduler) — notifications hook there after the
  per-batch commit.
- Phase 6 incident lifecycle (create/assign/status/severity), Phase 9
  response engine (approval/execution/failure/expiry), Phase 4/10 health
  probes and ingestion failure status were reused as event sources.
- No WebSocket/SSE infrastructure exists; no email integration existed.

## Notification architecture

`notification_service` is the single generation engine:

- Recipients are resolved by permission (alerts → `alerts:read`, incidents →
  assignee or `incidents:read`, approvals → `firewall:execute`,
  executions → `firewall:read`, system → `system:health` = admins), minus
  the actor.
- Idempotency: unique `(recipient_id, dedupe_key)`; storm cap of 50
  notifications per recipient/event-type/hour; repeated-activity alerts use
  an hourly bucket key.
- Transaction safety: generation runs inside a savepoint
  (`notify_safely`). A failure rolls back only the savepoint, never the
  caller's transaction, and is logged without payloads. Ingestion calls it
  after its per-batch commit and commits notifications separately.
- Critical alerts are always delivered in-app (documented preference
  behaviour); high alerts honour the user's preference. Email honours both
  the user preference and the global SMTP gate.
- Clicking a notification only navigates (alert/incident/response/firewall/
  health pages); no notification action executes a response.

## Supported event types

| Source | Events |
|---|---|
| Alert ingestion | `alert.new` (critical/high only), `alert.repeated_activity` (≥5 same source/rule in 1h) |
| Incidents | `incident.created`, `incident.assigned`, `incident.severity_increased`, `incident.contained`, `incident.resolved`, `incident.false_positive`, `incident.status_changed` |
| Response engine | `response.approval_required`, `response.approved`, `response.rejected`, `response.executed`, `response.failed`, `response.block_expired` |
| System | `system.health_failed` — only for verified failures (failed Wazuh ingestion runs; on-demand health page probes never generate notifications) |

## Delivery mechanism

Controlled polling (no Redis/WebSocket/SSE exists to reuse, and none was
added): the header polls `GET /api/notifications/unread-count` every 20s,
skips polls while the tab is hidden (`document.visibilityState`), tolerates
backend outages by keeping last-known state, and toasts only new
critical/high items (seen-id guarded, auto-dismiss 10s). Unread badge,
dropdown list, and toast all refresh without reloading the dashboard.

## Backend API changes (additive)

| Endpoint | Auth | Description |
|---|---|---|
| `GET /api/notifications` | authenticated (own only) | List with `category`, `read_status`, `severity`, pagination; newest first |
| `GET /api/notifications/unread-count` | authenticated (own only) | `{unread_count}` |
| `PATCH /api/notifications/{id}/read` | own only (foreign → 404) | Mark one read |
| `POST /api/notifications/read-all` | own only | Mark all read (audit-logged) |
| `DELETE /api/notifications/{id}` | own only (foreign → 404) | Delete (audit-logged) |
| `GET /api/notification-preferences` | authenticated (own) | Preferences + global email status flags |
| `PUT /api/notification-preferences` | authenticated (own) | Partial preference update (audit-logged) |
| `POST /api/notifications/test-email` | `system:settings` | Explicit admin test email; 422 when SMTP unconfigured/failing |

## Frontend pages and components

- Header bell: unread badge from real notifications, dropdown with latest
  five + operations summary, 20s polling, critical/high toast.
- `/notifications` (new): filters (category/read/severity), mark-read,
  delete, mark-all-read, pagination, deep links, loading/empty/error states.
- Settings: notification preferences are now server-backed (replaces the
  localStorage panel) with email-status text and an admin-only test-email
  button.
- Navigation: Notifications entry (all authenticated users).
- BFF: `lib/notification-proxy.ts` + `/api/notifications`, `/api/notifications/[...path]`,
  `/api/notification-preferences` routes (CSRF + same-origin on mutations,
  whitelisted paths/queries only).

## Database models and migrations

Migration `d4a6b8c3e5f7` (from `f8b3d9e2c6a4`), additive, applied to
`_test` by the suite and to the dev DB with explicit approval
(`d4a6b8c3e5f7 (head)`; alerts 219 / incidents 1 unchanged):

- `notifications` — recipient FK (cascade), event/category/severity checks,
  related entity type/id, unique `(recipient_id, dedupe_key)`, indexes on
  `(recipient_id, created_at)`, `(recipient_id, read_at)`, `category`.
- `notification_preferences` — per-user row; in-app categories default on,
  email defaults off.

No `NotificationDeliveryAttempt` table: delivery attempts are bounded-retry
in-process and failures are logged/audited, which fits the single-process
architecture without extra storage complexity.

## Email configuration

Optional and **disabled by default**. Server-side only, via `.env`
(documented in `backend/.env.example` with placeholders):

```
EMAIL_ENABLED=false
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=
SMTP_USE_TLS=true
SMTP_TIMEOUT_SECONDS=10
EMAIL_MAX_ATTEMPTS=2
```

Validation: enabling requires `SMTP_HOST` + `SMTP_FROM`. Credentials are
`SecretStr` and never returned by any API (preferences expose only
`email_globally_configured`/`email_globally_enabled` booleans). Each
notification email contains title, severity, UTC timestamp, short
description and the related entity reference — never secrets. Delivery
failures never affect ingestion or in-app records. Test emails are sent
only on explicit admin POST (never automatically; never in tests — SMTP is
mocked).

## Security and RBAC controls

- Ownership enforced in every query; foreign notification IDs return an
  identical 404 (no IDOR oracle). Unauthenticated → 401.
- Mutations via BFF require same-origin + CSRF; live-verified 403 without.
- Descriptions are plain text (React-escaped; no HTML rendering), length
  capped; related-entity links are built from validated entity types/UUIDs.
- Preferences cannot bypass authorization: recipient resolution is
  permission-based on the backend; users only edit their own preferences.
- Test-email requires `system:settings` (403 for analyst — tested).
- No firewall/SSH operation is reachable from any notification endpoint;
  Phase 9 modes/approvals and protected-IP safeguards are untouched.

## Tests executed

- Backend full suite vs PostgreSQL `_test`: **183 passed** (178 prior + 5
  new Phase 13 tests: alert/incident creation + ownership + dedupe,
  preferences with critical-always-visible, response/system events +
  mark-all/delete + storm cap, email disabled-by-default + failure
  isolation + test-email RBAC, ingestion-isolation on notification failure).
- Frontend: `npm run lint` ✅ · `npm run typecheck` ✅ · `npm run build` ✅
  (32 routes incl. `/notifications`, `/api/notifications`, `/api/notification-preferences`).
- Migration checks: `alembic heads/current` = `d4a6b8c3e5f7 (head)` on dev DB.
- Live smoke (dev DB, approved migration; synthetic alert
  `phase13-live-alert-1` inserted to exercise the real notify path):
  notification generated for admin (critical, alert-linked), list/unread
  correct, PATCH via BFF 200 (403 without CSRF), preferences PUT round-trip
  via BFF, test-email while unconfigured → 422 (nothing sent), `/notifications`
  and `/settings` rendered 200 with the notification and preferences.
  Note: the first live render exposed a server/client boundary bug
  (`notificationHref` imported from a client module by the server page);
  it was moved to `lib/notification-links.ts`, rebuilt, and re-verified
  live (alert deep-link renders, no server error). Reported honestly here.
- Secret scan: clean. No real firewall action performed.

## Known limitations

- Delivery is polling-based (20s); there is no WebSocket/SSE transport.
- Email sending is synchronous-in-transaction with bounded retries/timeouts
  (lab scale); a dedicated queue would be needed at production scale.
- System-health notifications cover verified ingestion-run failures today;
  on-demand health probes intentionally do not create notifications (no
  notifications merely because a page was opened).
- Simulated (dry-run/skipped) responses intentionally do not generate
  "executed" notifications; only real executions do.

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

Sign in, open **Notifications** (bell badge), trigger a critical alert via
Wazuh sync/ingest or create/assign an incident, watch the badge update
within ~20s and the toast appear, mark read/delete, then adjust
preferences under **Settings**. To try email: set `EMAIL_ENABLED=true` plus
SMTP_* in `backend/.env`, restart the backend, enable "Email delivery" in
Settings, and use **Send test email** (admin only).
