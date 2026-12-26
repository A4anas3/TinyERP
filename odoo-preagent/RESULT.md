# TinyERP Copilot (`odoo-preagent`) — Completion Summary

## Overview
Finished all remaining migration, cleanup, auth, UI, A2A, ERP demo store, and verification work from `/workspace/PROMPT.md`. Supabase and SSB references have been removed across backend and frontend, `odoo-Auth` RS256 JWT/JWKS integration is complete, customer/admin/A2A endpoints and pages are ready to run out of the box with seeded demo data (MongoDB with automatic in-memory fallback), and the frontend production build passes cleanly.

**Git push was NOT performed** (per instructions).

## What Changed

### 1. Supabase Removed & `odoo-Auth` RS256 JWT/JWKS Integrated
- **Backend**
  - `backend/security/jwt_auth.py`: Stateless RS256 JWT verification via `PyJWKClient` against `AUTH_JWKS_URL` / `AUTH_JWK_SET_URI` (default `http://localhost:8081/.well-known/jwks.json`) and `AUTH_ISSUER` (default `http://localhost:8081`). Parses `sub`, `email`, and `roles` claims; exposes `get_current_user_payload`, `get_current_user`, `require_admin_role`, `require_staff_role`, and `get_current_user_with_email`.
  - `backend/security/tenant.py`, `backend/tinyerp/core/auth_context.py`, `backend/tinyerp/core/config/settings.py`, `backend/.env.example`: Replaced Supabase settings with `odoo-Auth` config (`AUTH_SERVICE_URL`, `AUTH_JWKS_URL`, `AUTH_ISSUER`, `A2A_PUBLIC_URL`, `ERP_DEMO_SEED`).
- **Frontend**
  - Removed `frontend/src/lib/supabaseClient.js` and `@supabase/supabase-js` from `frontend/package.json` / `package-lock.json`.
  - Added `frontend/src/lib/authApi.js` calling `VITE_AUTH_URL` (default `http://localhost:8081`) per `/workspace/AUTH-README.md`: `/auth/signup`, `/auth/login`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/refresh` (single-flight rotation lock), `/auth/logout`, `/auth/me`. Access token kept in memory; refresh token in `sessionStorage`.
  - Updated `frontend/src/lib/AuthContext.jsx`, `frontend/src/lib/aiApi.js`, `frontend/src/services/chatService.js`, `frontend/src/services/erpService.js` to attach `Authorization: Bearer <token>` and retry once on 401 via `refreshOnce()`.
  - Added auth pages: `LoginPage.jsx`, `SignupPage.jsx`, `AuthUtilityPages.jsx` (`/verify-email`, `/forgot-password`, `/reset-password`).

### 2. SSB Removed & Replaced with TinyERP Branding/Modules
- **Deleted SSB files**: `ssbCommands.js`, `SsbA2uiViews.jsx`, `ssbCatalog.js`, `oirAnswerKeys.js`, `gpeSubmission.js`, `runSsbStream.js`, `ssbCoreAiAdapter.js`, `ssbThreadListAdapter.js`, `SEO.jsx`, `SubcategorySelect.jsx`, `frontend/src/utils/playBell.js`, and `backend/tinyerp/skills/md_importer.py`.
- **Fixed broken post-rename references & leftovers caught in this run**:
  - `backend/tinyerp/core/database/__init__.py`: Replaced stale `init_ssb_core_mongodb` / `close_ssb_core_mongodb` imports with `init_tinyerp_mongodb`, `init_mongodb`, `close_tinyerp_mongodb`, `close_mongodb`.
  - `backend/tinyerp/strands/memory/mongo_session_storage.py`: Switched to `core_mongo.init_tinyerp_mongodb()`, default DB `tinyerp_ai`, and Redis prefix `tinyerp:strands:snap:`.
  - `backend/tinyerp/strands/agents/orchestrator.py`: Switched graph entry nodes from SSB specialist IDs to `("finance_analyst", "procurement_agent", "inventory_planner")`.
  - `backend/tinyerp/strands/agents/todos.py`, `long_term_memory.py`, `session_memory.py`, `shared_turns.py`, `tools/web_tools.py`, `core/media.py`, `core/steering.py`, `core/pdf/pdf_builder.py`, `core/pdf/weasyprint_builder.py`, `core/pdf/gcs_pdf_store.py`, `core/storage/private_object_store.py`, `memory/manager.py`, `memory/session.py`, `memory/summarizer.py`: Removed remaining SSB keys, magic headers, env vars, prompts, and title heuristics.
  - `frontend/src/features/chat-ui/`: Cleaned SSB text/classes/symbols in `ConversationItem.jsx` (also fixed `getPracticeTrack` -> `getModuleTrack` runtime ReferenceError), `SearchConversations.jsx`, `ContributeForm.jsx`, `AgentStepTimeline.jsx`, `MarkdownRenderer.jsx`, `ImageGeneration.jsx`, `ImageGallery.jsx`, `TerminalOutput.jsx`, `inlineSurfaces.js`, `lib/utils.js`, `chat-ui-v2.css`, and all `components/elements/a2ui/*` files (`a2uiMessages.js`, `childReferences.js`, `copilotMessages.js`, `A2uiSurfaceCard.jsx`, `erpCatalog.js`, `mixedUI.js`).
  - Verified zero remaining Supabase references and zero remaining SSB code/UI references (only explicit assertion/comment notes confirming SSB removal in `test_tinyerp_smoke.py` and `seeder.py`).

### 3. UI & Routing Fixes
- `frontend/src/App.jsx`: Fixed `ChatFilesPage` import from named `{ ChatFilesPage }` to default import (this was failing `vite build`).
- `frontend/src/features/chat-ui/ChatUIV2.jsx`: Consumed `location.state.seedPrompt` so clicking **Ask Copilot** from `/orders` pre-fills the chat composer cleanly.
- Verified responsive `AppShell`, role-based nav (`Copilot`, `Orders`, and `Admin Console` for `ADMIN` role), order status KPI/filter/create UI (`OrdersPage.jsx`), and admin console tabs (`Overview`, `Orders`, `POs & Approvals`, `Invoices & Stock`, `A2A Agent Card`).

### 4. A2A, ERP Demo Store, Admin RBAC & Config
- `backend/tinyerp/a2a/routes.py`: Public `GET /.well-known/agent.json` generated dynamically from `erp_tools.yaml` and `strands_config.yaml`; JWT-guarded `POST /a2a` (JSON-RPC 2.0 & simple REST) and `GET /a2a/tasks/{task_id}`.
- `backend/tinyerp/erp/store.py`: Realistic seeded orders, purchase orders, invoices, inventory alerts, two-phase PO approval proposals, and audit logs with MongoDB persistence and automatic in-memory fallback.
- `backend/tinyerp/erp/routes.py`: Customer `/api/erp/*` routes and `ADMIN`-guarded `/api/admin/*` routes.
- `backend/tinyerp/core/config/erp_tools.yaml`: Declarative YAML registry for toggling/extending ERP tools and A2A metadata.
- `backend/tinyerp/strands/api/routes.py`: Kept Strands multi-agent orchestrator, specialists, skills, memory, and LiteLLM proxy integration intact.

### 5. Docs, Env & Docker
- Updated `README.md`, `backend/.env.example`, `frontend/.env.example`, `docker-compose.yml` (includes `mongo`, `redis`, `litellm`, `backend`, `frontend`, and external `odoo-Auth` note/env), and `frontend/Dockerfile` (added `NODE_OPTIONS=--max-old-space-size=4096` for reliable production builds).

## Verification Results

| Check | Result | Details |
| --- | --- | --- |
| Supabase / SSB grep audit | **PASS** | 0 Supabase hits; 0 SSB code/UI/branding hits (only 3 comment/test-assertion lines confirming removal). |
| Backend Python AST & internal import check | **PASS** | 113 Python files, 113 modules parsed with **0 syntax errors** and **0 internal import issues**. `python3 -m compileall -q backend/` exited `0`. |
| Backend `pytest` | **BLOCKED (env)** | `pytest` and `pip` are not installed in this container (`/usr/bin/python3` 3.11.2 stdlib only, no virtualenv present). Run `cd backend && pip install -r requirements.txt && pytest tests/test_tinyerp_smoke.py` in a Python env with dependencies. |
| Frontend `npm install --no-audit --no-fund` | **PASS** | Completed cleanly (`added 3 packages in 3s`, no `@supabase/supabase-js`). Note: engine warnings for Node v20 vs some transitive deps requiring >=22, build still succeeds. |
| Frontend `npm run build` | **PASS** | First run failed on `ChatFilesPage` named vs default import (`App.jsx`); fixed. Second run hit Node's default 2GB heap OOM during bundling; succeeded cleanly with `NODE_OPTIONS="--max-old-space-size=4096" npm run build` (`✓ built in 1m 40s`, exit code `0`). |

## How to Run

### 1. Start `odoo-Auth` (separate microservice on `:8081`)
Set `FRONTEND_URL=http://localhost:5173` in `odoo-Auth`.

### 2. Configure environment files
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp litellm/.env.example litellm/.env
```

### 3. Run locally
```bash
# Backend (FastAPI, works with or without MongoDB via seeded in-memory fallback)
cd backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000

# Frontend (Vite dev server)
cd frontend && npm install && npm run dev

# Production frontend build (4GB heap recommended due to mermaid/shiki/copilotkit bundle)
cd frontend && NODE_OPTIONS=--max-old-space-size=4096 npm run build

# Backend tests (in an env with requirements.txt installed)
cd backend && pytest tests/test_tinyerp_smoke.py

# Optional: LiteLLM proxy (required for live LLM chat replies)
cd litellm && python run_proxy.py
```

Or with Docker Compose (with `odoo-Auth` running on host `:8081`):
```bash
docker compose up --build
```
