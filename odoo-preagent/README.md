# TinyAI: the TinyERP assistant

`backend/` is the service behind the **TinyAI** page in the main TinyERP frontend. It answers questions about learners, schedule, fleet and finance from live TinyERP data.

- **Read-only.** It has 85 lookup tools and each one only sends `GET` requests to the TinyERP API, plus one search tool for the coaching guide. It cannot change records.
- **Same access as the user.** It calls TinyERP with the signed-in user's own token, so TinyERP applies its normal role rules. Each role is also offered only its own tools (table below).
- **Personal data.** Birth dates, addresses, parent contacts, licence numbers and file links are removed before the model sees a record. Learner names and phone numbers are sent to the configured AI provider.

### What each role can ask

| Role | Page | Reads |
|---|---|---|
| `OWNER` | `/staff/tinyai` | Whole school |
| `STAFF` | `/staff/tinyai` | Whole school, except payroll, pay rates, reports, running costs, income dashboard and settings |
| `INSTRUCTOR` | `/instructor/tinyai` | Own timetable, notes to write, earnings and breakdown reports; progress of learners they teach |
| `LEARNER` | `/learner/tinyai` | Own record, lessons, packages, classes, progress, mock tests, documents and fees |
| `PARENT` | `/parent/tinyai` | Own children's summary, lessons, progress and fees, when parent viewing is on |

Everyone can also read the course list, their own notifications and the coaching guide passages meant for them (`audience` in each guide file). With several roles, the highest one in this table is used. The office specialists and `/a2a` stay `OWNER` and `STAFF` only.

`AUTH_ROLE_MAP_USER` and `AUTH_ROLE_MAP_ADMIN` work as in `driving-school`, for logins without a school role. Set both services the same, or leave them blank.

## Run TinyAI

With Docker, from the repository root (set `LITELLM_MASTER_KEY` and `SARVAM_API_KEY` in `.env` first):

```bash
docker compose --profile ai up -d --build
curl http://localhost:8000/health
```

Without Docker, with `auth-service` on 8081 and `driving-school` on 8082:

```bash
cd odoo-preagent
cp backend/.env.example backend/.env
cp litellm/.env.example litellm/.env       # same LITELLM_MASTER_KEY in both files, plus a provider key
(cd backend && pip install -r requirements.txt && uvicorn main:app --port 8000)
```

Start the model proxy as described in `litellm/README.md`. `/health` shows whether TinyERP (`erp`) and the proxy (`llm`) can be reached.

| Setting | Default | Purpose |
|---|---|---|
| `ERP_API_BASE_URL` | `http://localhost:8082` | TinyERP API |
| `AUTH_JWKS_URL`, `AUTH_ISSUER` | `http://localhost:8081...` | Checks the user's token. The issuer must equal `JWT_ISSUER` |
| `CORS_ORIGINS` | local dev ports | Web addresses allowed to call TinyAI |
| `LITELLM_PROXY_URL`, `LITELLM_MASTER_KEY` | `http://127.0.0.1:4001/v1` | Model proxy |
| `QDRANT_URL`, `QDRANT_API_KEY` | `http://127.0.0.1:6335` | Coaching knowledge search |
| `COACHING_EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding model on the proxy. `local` never calls a provider |

Tools are listed in `backend/tinyerp/core/config/erp_tools.yaml` (set `enabled: false` to turn one off). The assistant's instructions are in `backend/tinyerp/strands/config/strands_config.yaml`. Run one worker only: active runs are kept in memory.

### Coaching knowledge

Policy, licence process, lesson plan and teaching questions are answered from `backend/knowledge/coaching/*.md` through `search_coaching_knowledge`, with the source named. Live records always come from TinyERP. After starting Qdrant, and after every change to these files, load them:

```bash
docker compose exec tinyai python -m tinyerp.rag.ingest     # Docker
cd backend && python -m tinyerp.rag.ingest                  # without Docker
```

If the embedding model cannot be reached, ingest uses a local keyword embedder and says so. Run it again when the model is available. Each `##` heading becomes one searchable passage.

Tests: `cd backend && pytest tests`

---

# Older standalone demo

The rest of this file describes the original standalone copilot in `frontend/`. Its orders, purchase orders and stock screens use sample data (`ERP_DEMO_SEED=true`) and are not connected to TinyERP.

## Architecture
- **Auth (External Microservice)**: `odoo-Auth` (Java 21 + Spring Boot, port `8081`)
  - Signs 15-minute RS256 access tokens (`iss`, `sub`, `email`, `roles: ["USER" | "ADMIN"]`) + 7-day rotating refresh tokens
  - Publishes public JWKS at `GET http://localhost:8081/.well-known/jwks.json`
  - **NOT merged into this repo** — backend verifies JWTs statelessly via JWKS; frontend calls `VITE_AUTH_URL` directly for login/signup/refresh/logout.
- **Backend (`backend/`)**: FastAPI + AWS Strands multi-agent engine + LiteLLM proxy + Skills + Memory + A2A + ERP REST APIs
  - `GET /.well-known/agent.json` — Public A2A Agent Card (auto-generated from YAML configs)
  - `POST /a2a` — JWT-authenticated A2A task delegation (JSON-RPC 2.0 & simple REST)
  - `GET /api/erp/orders`, `POST /api/erp/orders`, `GET /api/erp/summary` — Customer order & status APIs
  - `GET /api/admin/*` — `ADMIN`-guarded overview, orders status updates, POs, invoices, inventory alerts, two-phase PO approvals, audit logs
  - `POST /tinyerp/runs` & `GET /tinyerp/runs/{id}/events` — Strands multi-agent SSE chat runtime
  - `backend/tinyerp/core/config/erp_tools.yaml` & `backend/tinyerp/strands/config/strands_config.yaml` — Easy-to-extend YAML configs
- **Frontend (`frontend/`)**: Vite + React 18 + Tailwind v4 + `@assistant-ui/react`
  - Auth pages: `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`
  - ERP Copilot Chat (`/` & `/c/:conversationId`) with slash commands, ERP module sidebar, tool cards, PDF/diagram viewers
  - Customer Orders (`/orders`) with status KPI cards, filters, search, order creation, and "Ask Copilot"
  - Admin Console (`/admin`, `ADMIN` role) with KPI overview, order status management, two-phase PO approvals, invoices/stock, and live A2A Agent Card tester
- **LiteLLM Proxy (`litellm/`)**: Model routing, key pooling, and fallbacks.

## Structure
```text
odoo-preagent/
├── docker-compose.yml        # mongo, redis, litellm, backend, frontend (+ external odoo-Auth note)
├── litellm/                  # LiteLLM proxy config & env example
├── backend/
│   ├── main.py               # FastAPI entrypoint (A2A + ERP + Admin + Strands + Skills)
│   ├── security/             # RS256 JWKS verifier (AUTH_JWKS_URL / AUTH_ISSUER) & tenant helper
│   ├── gateway/              # LiteLLM proxy client + token budget tracker
│   ├── skills_md/            # Starter ERP SOPs (erp-reporting, generate-svg)
│   ├── tests/                # Pytest smoke & RS256/RBAC/A2A integration tests
│   └── tinyerp/
│       ├── a2a/              # /.well-known/agent.json & POST /a2a
│       ├── erp/              # Seeded Mongo/in-memory ERP store + /api/erp & /api/admin routes
│       ├── core/             # Config (erp_tools.yaml, settings.py), auth_context, DB/Redis, PDF
│       ├── memory/           # Long-term + session memory
│       ├── skills/           # Versioned skill registry & admin API
│       └── strands/          # Orchestrator, 4 ERP specialists, tools, SSE routes
└── frontend/
    ├── Dockerfile
    ├── src/lib/authApi.js    # odoo-Auth client with single-flight refresh rotation
    ├── src/lib/AuthContext.jsx
    ├── src/services/         # chatService.js, erpService.js
    ├── src/pages/            # Login, Signup, AuthUtilityPages, Orders, AdminDashboard
    └── src/features/chat-ui/ # Clean ERP Copilot chat workspace
```

## Quick Start

### 1. Start `odoo-Auth` (separate repo, port `8081`)
Set `FRONTEND_URL=http://localhost:5173` (no trailing slash) in `odoo-Auth`'s `.env` so CORS allows this frontend.

### 2. Configure `.env` files
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp litellm/.env.example litellm/.env
```

Key auth env vars:
- **Backend (`backend/.env`)**:
  - `AUTH_SERVICE_URL=http://localhost:8081`
  - `AUTH_JWKS_URL=http://localhost:8081/.well-known/jwks.json`
  - `AUTH_ISSUER=http://localhost:8081`
  - `ERP_DEMO_SEED=true` (only for the demo screens; seeds demo orders, POs, invoices, stock alerts automatically; works without MongoDB)
- **Frontend (`frontend/.env`)**:
  - `VITE_AUTH_URL=http://localhost:8081`
  - `VITE_AI_BASE_URL=http://localhost:8000`

### 3. Run Locally
```bash
# Backend (FastAPI)
cd backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000

# Frontend (Vite)
cd frontend && npm install && npm run dev

# Optional: LiteLLM Proxy (needed for live LLM chat replies)
cd litellm && python run_proxy.py
```

Or run the stack with Docker Compose (with `odoo-Auth` running on host port `8081`):
```bash
docker compose up --build
```

## Testing
```bash
cd backend && pytest tests/test_tinyerp_smoke.py
cd frontend && NODE_OPTIONS=--max-old-space-size=4096 npm run build
```

## Extending Tomorrow (Hackathon Tips)
- **Add or toggle an ERP tool**: edit `backend/tinyerp/core/config/erp_tools.yaml` (updates `/api/erp/tools` and `/.well-known/agent.json` automatically).
- **Promote a user to `ADMIN`**: insert into `user_roles` in `odoo-Auth`'s PostgreSQL database per the auth README, then log in or refresh token.
