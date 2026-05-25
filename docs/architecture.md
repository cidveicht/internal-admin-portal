# Architecture

## Overview

The portal is a single-page React app served by a Node API. There's no SSR; the
audience is internal staff on a managed network and the page-weight argument
that usually motivates SSR doesn't apply.

```
                 +-------------+
   browser  ---> |  Vite SPA   | --- XHR / fetch ---> +--------------+
                 | (React)     |                       |  Express API |
                 +-------------+                       |  (Node 20)   |
                                                       +------+-------+
                                                              |
                                                              v
                                                       +--------------+
                                                       |  PostgreSQL  |
                                                       +--------------+
```

## API conventions

- All routes live under `/api/v1`.
- Mutating routes (POST, PATCH, DELETE) require a JWT and pass through the
  audit middleware.
- Validation is handled by Zod schemas in `server/src/schemas`. Schemas are
  the single source of truth: handlers receive the parsed shape, and the
  same schema definitions are referenced from the client where useful.
- Errors come back as `{ "error": { "code": "...", "message": "..." } }`.
  Codes are stable strings the UI can switch on; messages are human-readable.

## Data model

Five tables carry the bulk of the domain:

- `users` -- authenticated principals.
- `clients` -- the firm's clients.
- `engagements` -- one piece of work for a single client. Belongs to one
  client and one lead manager.
- `time_entries` -- a person's logged hours against an engagement.
- `audit_log` -- append-only record of who did what.

Reports read from `time_summary_v`, a view that joins time entries with
engagement and client metadata. We considered materialising it. The row
counts at the original client (around 80k entries/year) didn't justify the
extra moving part.

## Auth

JWTs are signed with HS256 and stored in localStorage. We looked at moving to
httpOnly cookies in late 2023; the SPA is served from the same origin as the
API, the threat model is internal-network, and the cookie migration would
have cost more than it was worth at that point. Decision recorded in
`docs/decisions/0002-jwt-storage.md` (omitted from this anonymised export).

## Audit log

Every non-GET request is recorded with:

- actor (user id, role at the time of the action)
- action (`http.<method>.<resource>`)
- target (resource type and id, when extractable from the route params)
- a JSON diff of the request body, with sensitive keys redacted (passwords,
  tokens, secrets, API keys)

Writes to the audit table are best-effort. If the audit insert fails, the
request still succeeds. Losing client work over an observability problem is
the wrong trade. Failures surface through the standard error log.

## Reporting

The report builder is the only feature the analyst team interacts with
directly, and a few choices follow from that:

- Filters live in the URL so reports are shareable over Slack and email.
- Server-side pagination, sorting, and filtering. The client never tries to
  slice a full result set.
- Export endpoints (`/reports/run.csv`, `/reports/run.pdf`) accept the same
  query string as the HTML view, so "what you see is what you export"
  actually holds.
