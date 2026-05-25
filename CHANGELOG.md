# Changelog

Notable changes since the rewrite started. Dates are when the work landed on
main; staging and prod usually lag by a couple of days.

## 1.4.1 - 2024-10-08

### Security
- Replaced the placeholder hash used by the login timing defence. The old
  string was 62 chars; bcryptjs short-circuits on length mismatch, so the
  missing-user branch was returning ~100ms faster than the wrong-password
  branch. Now generates a real bcrypt hash of a random string at startup.
  Caught in internal review; no evidence of exploitation.
- Restricted `GET /users` and `GET /users/:id` to admin and manager. Lower
  roles could previously enumerate the directory and harvest emails.
- Pinned JWT verify to HS256 and added a role allow-list check on decode.

### Fixed
- DATE columns now round-trip as `YYYY-MM-DD` strings instead of being parsed
  into a JS Date (and then JSON-serialised as a full ISO timestamp). The
  time-entry edit modal couldn't pre-fill `<input type="date">`; this is the
  cause.
- NUMERIC columns (`budget_hours`, `hours`) now arrive as numbers. A zero
  `budget_hours` was rendering as a fully-filled red progress bar because
  `"0.00"` is truthy.
- Audit `to=` filter switched from `<= to + 1 day` to `< to + 1 day`. The
  inclusive comparison was occasionally pulling in a record at the next day's
  midnight.
- Audit `action` filter is now case-insensitive (`ILIKE`).
- Audit middleware stopped writing `target_id='login'` for `/auth/login`.
  We only treat the second path segment as a target id when it's numeric.
- `DELETE /engagements/:id` now refuses with 409 when time entries are
  attached. Same shape as the existing client-with-engagements check. The
  cascade FK is still there for test cleanup; the route check stops it from
  being reachable in production.

### Changed
- Viewers are now read-only on time entries (POST/PATCH require analyst+).
- Analysts and viewers can't pass `user_id` to the time-entry list endpoint
  to read other people's entries; the server 403s rather than silently
  overriding the filter.
- Dashboard "Recent activity" widget scopes to the requester's own entries
  for analyst and viewer roles.
- Engagement PATCH now validates `ends_on >= starts_on` against the resulting
  state, not just the incoming body.
- Admin can no longer demote or deactivate themselves via PATCH (DELETE was
  already guarded).
- Audit redaction widened: `new_password`, `current_password`, `access_token`,
  `refresh_token`, `api_key`, `private_key`.

### Accessibility
- Modal dialog now manages focus on open and close, and traps Tab inside.
- `aria-labelledby` uses `useId()` so stacked dialogs don't share an id.
- New `<Field>` component auto-associates labels with their input. Every
  form modal in the app uses it.
- Skip link to main content.
- `scope="col"` on table headers.

## 1.4.0 - 2024-09-12

### Added
- PDF export for the reports view (was CSV-only).
- Optional date-range filter on the audit log page.

### Changed
- JWT secret loader now fails closed on startup. Caught a staging deploy
  that had been silently using an ephemeral secret since June.

### Fixed
- Time-entry edit form would discard the description field on validation
  errors. `defaultValues` was stale; moved into a `useEffect` keyed on entry
  id.

## 1.3.0 - 2024-05-30

### Added
- Self-service report builder. Filters: client, engagement, user, role, date
  range, billable. Server-side paginated.
- `time_summary_v` view that backs the report queries.

### Changed
- Pagination state lifted to the URL so reports are shareable over Slack /
  email.

## 1.2.1 - 2024-03-04

### Fixed
- Audit log writes no longer fail the underlying request if the audit table
  is unavailable. The Sunday tablespace fill (3rd) cascaded 500s for ~40
  minutes; losing client work over an observability problem was clearly the
  wrong trade.

## 1.2.0 - 2024-02-19

### Added
- Engagement archival. Closed engagements are hidden from the default list
  but still reachable through the report builder.

## 1.1.0 - 2023-11-07

### Added
- Audit log middleware. Captures actor, action, target, and a redacted body
  diff for every non-GET request.
- Admin-only audit log viewer with filters.

## 1.0.0 - 2023-09-25

First production release. Replaced the legacy PHP app for the operations team.

Included: auth (JWT), four-role RBAC, clients / engagements / time entries
CRUD, CSV export for list views, dashboard with KPIs.
