---
name: Frontend Vite workflow detection
description: The restart_workflow tool cannot detect port 5173 for the Vite-based frontend artifact, even when Vite is running and serving HTTP 200. The fix is to serve the built frontend from FastAPI.
---

## Problem
`restart_workflow` for `artifacts/frontend: web` always fails with "DIDNT_OPEN_A_PORT" even though Vite starts correctly, opens port 5173, and serves HTTP 200. Verified with curl. The workflow runner's port detection mechanism cannot see port 5173 regardless of how the process is launched (direct command, bash script, FIFO stdin, pipe stdin, etc.).

## Fix Applied
Serve the pre-built React frontend from FastAPI as static files:
1. Build: `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/frontend run build` → outputs to `artifacts/frontend/dist/public/`
2. FastAPI `app/main.py`: mount `/assets` StaticFiles, add `/{full_path:path}` catch-all route that serves `index.html` for SPA routing
3. API server `artifact.toml`: change `paths = ["/api"]` → `paths = ["/"]` so the proxy routes all traffic to port 8000
4. Frontend `artifact.toml`: change `paths = ["/"]` → `paths = ["/vite-dev"]` to avoid path conflict

**Why:** The proxy routes by artifact.toml paths; FastAPI handles both `/api/v1/*` (API) and everything else (static frontend). API routes registered first take priority over the catch-all.

## When to rebuild frontend
Any change to frontend source code requires running:
```
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/frontend run build
```
Then restart the API server (or just reload — uvicorn --reload detects no Python changes but serves the new static files immediately).

## Vite stdin issue (root cause, if ever debugging)
Vite 7+ exits when stdin receives EOF (no TTY in workflow runner context). Adding `</dev/null` to npm script, FIFO pipes, `tail -f /dev/null |` — none of these helped because the workflow runner kills the process when port detection fails, creating a catch-22. The process IS running and serving HTTP 200; it's purely a runner detection bug.
