# Internal Administration & Reporting Portal

> Anonymised reconstruction of work delivered under NDA. Client identifiers,
> branding, and proprietary business logic have been replaced with generic
> equivalents. The architecture, feature set, and code patterns mirror the
> production system.

A modernisation of a legacy PHP/jQuery administration tool, rebuilt as a
TypeScript SPA backed by a Node API. Used by the operations and analyst teams
of a mid-sized professional services firm to manage clients, engagements, time
tracking, and ad-hoc reporting.

## What's in here

- Four-role RBAC (admin, manager, analyst, viewer) enforced on both the API
  and the UI.
- Audit logging of every mutating request, written by middleware so route
  handlers don't have to remember to call it.
- A self-service report builder. Analysts filter on client, engagement, user,
  role, date range, and billable flag, and export the result as CSV or PDF.
- CSV / PDF export for list views and reports.
- An accessible SPA: keyboard navigation, focus-managed dialogs, labelled
  form controls.

## Stack

| Layer    | Choice                                                 |
| -------- | ------------------------------------------------------ |
| Frontend | React 18, TypeScript, Vite, Tailwind, React Router 6   |
| Backend  | Node 20, Express, TypeScript, Zod                      |
| DB       | PostgreSQL 15                                          |
| Auth     | JWT (HS256) + bcrypt                                   |
| Export   | PDFKit, in-house CSV serializer                        |
| Infra    | Docker Compose for local dev, GitHub Actions for CI    |

## Layout

```
.
├── server/        Node API
├── web/           React SPA
├── docs/          Architecture and deployment notes
├── docker-compose.yml
└── README.md
```

## Running it

Prerequisites: Node 20+, Docker, npm.

```bash
# 1. Bring up Postgres
docker compose up -d db

# 2. API
cd server
cp .env.example .env
npm install
npm run migrate
npm run seed
npm run dev

# 3. Web (in a second terminal)
cd web
npm install
npm run dev
```

The web app runs on `http://localhost:5173`, the API on `http://localhost:4000`.

## Demo accounts

After seeding, the password is the same as the username for each account:

| Email                    | Role     |
| ------------------------ | -------- |
| `admin@helix.test`       | admin    |
| `manager@helix.test`     | manager  |
| `analyst@helix.test`     | analyst  |
| `viewer@helix.test`      | viewer   |

## More

- [Architecture notes](docs/architecture.md)
- [Deployment notes](docs/deployment.md)

## License

Source published as a portfolio sample. Reading and learning from it is fine;
redistribution or commercial use is not.
