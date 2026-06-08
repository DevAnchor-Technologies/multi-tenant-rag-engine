---
name: Express backend replaces FastAPI
description: The api-server artifact was previously wired to Python FastAPI; it now runs Node.js Express. drizzle-kit push fails without TTY.
---

# Express Backend Switch

## Rule
The `artifacts/api-server` artifact runs Node.js Express (not Python FastAPI). The old Python code lives in `artifacts/fastapi-backend/` and is no longer active.

**Why:** The monorepo's Express server in `artifacts/api-server/src/` implements the full OpenAPI spec. The artifact.toml was updated to `run = "PORT=8000 pnpm --filter @workspace/api-server run dev"`.

**How to apply:** When restarting the server or debugging API issues, target `artifacts/api-server`, not `artifacts/fastapi-backend`. The workflow name is still "FastAPI Backend" (legacy name).

## drizzle-kit push requires TTY
`drizzle-kit push --force` will fail in non-interactive shells with "Interactive prompts require a TTY terminal". 

**Fix:** Create tables directly with `executeSql` multi-statement SQL (no `params`). Run schema discovery first to check for incompatible existing tables (the old FastAPI backend used `varchar` IDs; Drizzle schema uses `uuid` — requires drop + recreate).

## DB Tables
All tables use UUID primary keys. Created via executeSql (not drizzle-kit):
- `companies`, `company_members`, `join_requests`, `documents`, `chat_sessions`, `chat_messages`
