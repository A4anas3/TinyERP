# LiteLLM proxy

The proxy configuration and launch files live here. Keep provider secrets in
`litellm/.env` or the proxy environment. The launcher also reads `AiAnalysis/.env`.

## Decision routing

The backend tries `gemini-decision-1` via `/v1/systemone`, then `sarvam-prism`
and `clef` via the authenticated LiteLLM pass-through route `/sarvam/v2/systemone`.
Image requests skip Prism. The backend uses its LiteLLM bearer key for every
attempt. The proxy injects `SARVAM_API_KEY` for both Sarvam models. Use a key
with access to the requested models.

Reload the proxy configuration before deploying the backend. If LiteLLM is
unavailable, the decision gateway returns an error after exhausting its
candidates. It never retries directly against Sarvam.

## Run locally on Windows

Run `litellm\start_proxy.bat` from the repository root. The local launcher loads
`litellm/.env` first and then `AiAnalysis/.env`, and binds only to
`http://127.0.0.1:4001`.

For a persistent local key and Admin UI credentials, copy `.env.example` to
`.env` and set `DATABASE_URL` to your PostgreSQL `litellm` database, then
replace the placeholder master key and UI password. PostgreSQL 18 is at
`127.0.0.1:5433` in this workspace. The local launcher uses development
defaults for the master key and UI username/password if omitted; do not expose
those defaults on a network.

The launcher enables LiteLLM's encrypted, short-lived UI session login by
default. This avoids requiring the enterprise-only JWT authentication setting
for dashboard API requests. Set `EXPERIMENTAL_UI_LOGIN=False` in `.env` to
explicitly disable that login flow.

## Run with Docker Compose

Copy `.env.example` to `litellm/.env` and set strong values before starting the
standalone proxy:

```powershell
docker compose -f litellm\docker-compose.yml up -d --build
```

The standalone Compose file also binds the proxy to the configured Tailscale
address. The root Compose service uses the same config and credentials.
