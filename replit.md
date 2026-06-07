# DocuQuery

A multi-tenant RAG (Retrieval-Augmented Generation) platform. Companies upload documents; employees query them. Data is strictly isolated per company — employees can only access their own company's data.

## Run & Operate

- Workflow: `artifacts/api-server: FastAPI Backend` — serves both the API and the pre-built React frontend (port 8000)
- To rebuild frontend after changes: `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/frontend run build`

## Stack

- **Backend**: Python 3.12 + FastAPI + SQLAlchemy + PostgreSQL
- **Frontend**: React 19 + Vite + TailwindCSS + shadcn/ui (built assets served by FastAPI)
- **Auth**: Clerk (Replit-managed, JWT verification via JWKS)
- **DB**: PostgreSQL (Replit-provisioned) + SQLAlchemy ORM (auto-migrate on startup)
- **Monorepo**: pnpm workspaces, Node.js 24, TypeScript 5.9

## Serving Architecture

FastAPI (port 8000) handles everything:
- `/api/v1/*` → API routes (Clerk-authenticated)
- `/assets/*` → Hashed static assets (JS, CSS) from the Vite build
- `/*` → SPA catch-all — serves `index.html` so React Router handles navigation

Frontend source: `artifacts/frontend/src/` — built to `artifacts/frontend/dist/public/`

## Where things live

- `artifacts/fastapi-backend/` — FastAPI backend root
  - `app/main.py` — FastAPI app + CORS + lifespan
  - `app/core/config.py` — settings (pydantic-settings, reads env vars)
  - `app/db/` — SQLAlchemy engine, session, init_db (auto-creates tables)
  - `app/models/` — SQLAlchemy ORM models (Company, CompanyMember)
  - `app/schemas/` — Pydantic request/response schemas
  - `app/middleware/auth.py` — Clerk JWT verification via PyJWKClient
  - `app/middleware/tenant.py` — tenant isolation dependency
  - `app/api/v1/deps.py` — shared FastAPI dependencies
  - `app/api/v1/endpoints/` — health, auth, companies endpoints
  - `app/api/v1/router.py` — API router wiring

## Architecture decisions

- **Company isolation in PostgreSQL (not Clerk Organizations)**: Replit-managed Clerk does not support Organizations, so tenant membership is tracked in a `company_members` table. Every protected endpoint resolves the user's company via `get_current_tenant()`.
- **JWT verification via JWKS**: Auth tokens are Clerk-issued JWTs. The FastAPI middleware fetches Clerk's JWKS endpoint and verifies signatures with PyJWT — no session storage needed.
- **One company per user**: Each user can belong to exactly one company. Enforced at the membership layer.
- **Auto-migration on startup**: `init_db()` calls `Base.metadata.create_all()` on boot — simple for early milestones, will be replaced with Alembic migrations later.
- **Roles**: `owner`, `admin`, `member` — owner is set on company creation, admins can manage members.

## Product

- Multi-tenant document Q&A platform
- Companies upload documents → stored as vector chunks in the DB
- Company employees query the system → answers sourced only from their company's documents
- No cross-company data access — enforced at every API layer

## API Endpoints (Milestone 1)

| Method | Path | Auth required | Description |
|--------|------|--------------|-------------|
| GET | `/api/v1/health` | No | Server health |
| GET | `/api/v1/health/db` | No | DB connectivity |
| GET | `/api/v1/auth/me` | Yes | Returns user's Clerk ID |
| GET | `/api/v1/auth/me/company` | Yes + member | Returns company + role |
| POST | `/api/v1/companies` | Yes | Create company (becomes owner) |
| GET | `/api/v1/companies/me` | Yes + member | Get own company info |
| GET | `/api/v1/companies/me/members` | Yes + member | List company members |
| POST | `/api/v1/companies/me/members` | Yes + owner/admin | Add a member |
| DELETE | `/api/v1/companies/me/members/{id}` | Yes + owner/admin | Remove a member |

## User preferences

- Frontend: Next.js
- Backend: Python FastAPI
- Auth: Clerk (Replit-managed)
- DB: PostgreSQL
- Multi-milestone approach — Milestone 1 = backend structure + auth

## Gotchas

- `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are auto-provisioned secrets (do not set manually)
- `DATABASE_URL` is Replit-managed — do not set manually
- Tables are auto-created on startup via `init_db()` — no migration command needed yet
- The JWKS URL is derived from the Clerk publishable key at runtime; cached after first fetch

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
