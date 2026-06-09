# DocuQuery — Multi-Tenant RAG Platform

A multi-tenant document Q&A platform. Companies upload documents; employees query them. Data is strictly isolated per company — employees can only access their own company's data.

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Backend** | Node.js 24 + Express 5 + Drizzle ORM |
| **Frontend** | React 19 + Vite 7 + TailwindCSS 4 + shadcn/ui |
| **Auth** | Clerk (OAuth) + Custom HS256 JWT (email/password) |
| **Database** | PostgreSQL + Drizzle ORM |
| **Storage** | Google Cloud Storage (GCS) |
| **Monorepo** | pnpm workspaces + TypeScript 5.9 |

## Project Structure

```
workspace/
  artifacts/
    api-server/     # Express backend (Node.js)
    frontend/       # React + Vite SPA
  lib/
    db/             # Drizzle ORM schema & database
    api-zod/        # Zod validation schemas
    api-client-react/# React Query hooks
    api-spec/       # OpenAPI spec
  scripts/          # Utility scripts
```

## Prerequisites

- Node.js 24+ (with pnpm)
- PostgreSQL 14+
- A Clerk account (for OAuth authentication)
- GCS bucket (for document storage)

## Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/DevAnchor-Technologies/multi-tenant-rag-engine.git
cd multi-tenant-rag-engine
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Set up environment variables

Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/docuquery
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
SESSION_SECRET=your_random_secret_string
GCS_BUCKET_NAME=your_bucket_name
GCS_PROJECT_ID=your_gcp_project_id
```

### 4. Set up the database

```bash
# Create the database
psql -c "CREATE DATABASE docuquery;"

# Run migrations
pnpm --filter @workspace/db run migrate
```

Or manually create the tables using the SQL schema below.

### 5. Start the backend

```bash
cd artifacts/api-server
PORT=8000 pnpm run dev
```

### 6. Build and serve the frontend

```bash
cd artifacts/frontend
pnpm run build
npx serve dist/public
```

### 7. Access the app

Open http://localhost:5173 in your browser.

---

## Database Schema

### Tables

| Table | Description |
|-------|-------------|
| `companies` | Workspace/company data |
| `company_members` | Users with roles (owner, admin, member) |
| `join_requests` | Self-registration requests for admin approval |
| `documents` | Uploaded documents (metadata + GCS reference) |
| `chat_sessions` | Chat conversations |
| `chat_messages` | Individual chat messages |

### Custom Types

- **memberrole**: `owner`, `admin`, `member`
- **joinrequeststatus**: `pending`, `approved`, `rejected`

### SQL Schema

```sql
CREATE TABLE companies (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE company_members (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  clerk_user_id VARCHAR(255),
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255),
  is_active BOOLEAN NOT NULL DEFAULT true,
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  password_reset_token VARCHAR(255),
  password_reset_expires_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE join_requests (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_at TIMESTAMP WITH TIME ZONE NOT NULL,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by_member_id VARCHAR(36) REFERENCES company_members(id) ON DELETE SET NULL
);

CREATE TABLE documents (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  company_id VARCHAR(36) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL,
  download_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE chat_sessions (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  company_id VARCHAR(36) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  member_id VARCHAR(36) NOT NULL REFERENCES company_members(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Chat',
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE chat_messages (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  session_id VARCHAR(36) NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  sources JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_company_members_clerk_user_id ON company_members(clerk_user_id);
CREATE INDEX ix_company_members_company_id ON company_members(company_id);
CREATE INDEX ix_join_requests_company_id ON join_requests(company_id);
CREATE INDEX ix_join_requests_email ON join_requests(email);
CREATE INDEX ix_companies_slug ON companies(slug);
```

---

## Architecture

### Authentication (Dual System)

- **Owners**: Sign in via Clerk (Google OAuth / social login)
- **Admins/Members**: Sign in via email/password (custom HS256 JWT)
- Backend verifies both Clerk JWT tokens and custom HS256 JWT tokens
- Every protected endpoint resolves the user's company via `resolveTenant()`

### Company Isolation

- Each user belongs to exactly one company
- Tenant membership tracked in `company_members` table
- All API endpoints enforce company-level filtering
- `clerk_user_id` is nullable for email-only members

### Document Storage

- Files uploaded via multer (memoryStorage, 50 MB limit)
- File bytes stored in GCS via ObjectStorageService
- `download_url` points to `/api/storage/objects/{uuid}`
- Only company members can access their company's documents

### API Routes

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/healthz` | No | Server health |
| POST | `/api/v1/auth/login` | No | Email/password login |
| POST | `/api/v1/auth/forgot-password` | No | Request password reset |
| POST | `/api/v1/auth/reset-password` | No | Reset password with token |
| POST | `/api/v1/auth/join-request` | No | Submit join request |
| GET | `/api/v1/auth/me` | Yes | Get current user |
| POST | `/api/v1/companies` | Yes | Create company |
| GET | `/api/v1/companies/me` | Yes | Get own company |
| GET | `/api/v1/companies/me/members` | Yes | List company members |
| POST | `/api/v1/companies/me/members` | Yes | Add member (owner/admin) |
| DELETE | `/api/v1/companies/me/members/:id` | Yes | Remove member (owner/admin) |
| POST | `/api/v1/documents` | Yes | Upload document |
| GET | `/api/v1/documents` | Yes | List company documents |
| POST | `/api/v1/query` | Yes | Send chat query |
| GET | `/api/v1/query/history` | Yes | Get chat history |

---

## Features

- **Multi-tenant company isolation** — strict data separation at every API layer
- **Owner creates company** — becomes owner via OAuth
- **Invite admins/members** — owner/admin can add members
- **Self-registration** — members can request to join; admin approval flow
- **Document upload** — real file uploads with GCS storage
- **Chat-based Q&A** — conversations with document sourcing
- **Change password** — flow for email-only users
- **Role-based permissions** — owner, admin, member roles

---

## Development

### Root commands

```bash
# Typecheck all packages
pnpm run typecheck

# Typecheck only libraries
pnpm run typecheck:libs

# Build a specific package
pnpm --filter @workspace/api-server run build
```

### Code generation

```bash
# Regenerate API client from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen
```

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `CLERK_PUBLISHABLE_KEY` | Yes | Clerk public key (OAuth) |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key (API) |
| `SESSION_SECRET` | Yes | Random string for JWT signing |
| `GCS_BUCKET_NAME` | No | GCS bucket for document storage |
| `GCS_PROJECT_ID` | No | GCP project ID |
| `PORT` | No | Backend port (default: 8000) |
| `FRONTEND_DIST` | No | Path to built frontend assets |

---

## License

MIT
