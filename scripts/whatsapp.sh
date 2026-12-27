#!/usr/bin/env bash
set -euo pipefail

# WhatsApp bridge and MCP server without Docker. Telegram is not started.
#   scripts/whatsapp.sh start|stop|status|qr|mcp
# Reads WHATSAPP_PORT and WHATSAPP_BRIDGE_API_KEY from the root .env.
# WHATSAPP_BRIDGE_BIN: bridge binary. Without it, it is built with Go 1.26+ and gcc on first start.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BRIDGE_DIR="$ROOT_DIR/whatsapp-server/whatsapp/bridge"
SERVER_DIR="$ROOT_DIR/whatsapp-server/whatsapp/server"
STORE_DIR="$BRIDGE_DIR/store"
BIN="${WHATSAPP_BRIDGE_BIN:-$STORE_DIR/whatsapp-bridge}"
PID_FILE="$STORE_DIR/bridge.pid"
LOG_FILE="$STORE_DIR/bridge.log"

setting() { sed -n "s/^$1=//p" "$ROOT_DIR/.env" | tail -1; }
PORT="$(setting WHATSAPP_PORT)"
PORT="${PORT:-8091}"
KEY="$(setting WHATSAPP_BRIDGE_API_KEY)"

running() { [ -f "$PID_FILE" ] && [ "$(readlink "/proc/$(cat "$PID_FILE")/exe" 2>/dev/null)" = "$(readlink -f "$BIN")" ]; }
require_key() { [ -n "$KEY" ] || { echo "Set WHATSAPP_BRIDGE_API_KEY in .env (openssl rand -hex 32)" >&2; exit 1; }; }
health() { curl -fsS --max-time 5 "http://127.0.0.1:$PORT/health"; }

case "${1:-}" in
  start)
    require_key
    if running; then echo "Already running on port $PORT"; exit 0; fi
    # The store holds the WhatsApp login.
    mkdir -p "$STORE_DIR"
    chmod 700 "$STORE_DIR"
    [ -x "$BIN" ] || (cd "$BRIDGE_DIR" && CGO_ENABLED=1 go build -buildvcs=false -o "$BIN" .)
    cd "$BRIDGE_DIR"
    (umask 077; TZ=Asia/Kolkata PORT="$PORT" BRIDGE_API_KEY="$KEY" setsid nohup "$BIN" >"$LOG_FILE" 2>&1 </dev/null & echo $! >"$PID_FILE")
    for _ in $(seq 20); do health 2>/dev/null && exit 0; sleep 0.5; done
    echo "The bridge did not start. See $LOG_FILE" >&2
    exit 1
    ;;
  stop) if running; then kill "$(cat "$PID_FILE")"; echo "Stopped"; else echo "Not running"; fi ;;
  status) health ;;
  qr)
    # Opening the QR endpoint starts a new pairing round when the last one expired.
    require_key
    curl -fsS --max-time 5 -H @- "http://127.0.0.1:$PORT/api/auth/qr" <<<"X-API-Key: $KEY" >/dev/null
    sleep 3
    health; echo
    tail -n 40 "$LOG_FILE"
    ;;
  mcp)
    require_key
    [ -x "$SERVER_DIR/.venv/bin/python" ] || {
      packages=("mcp[cli]>=1.6,<2" "httpx>=0.28.1" "requests>=2.32.3" python-dotenv)
      if command -v uv >/dev/null; then
        uv venv -q --python ">=3.11" "$SERVER_DIR/.venv" >&2
        uv pip install -q --python "$SERVER_DIR/.venv/bin/python" "${packages[@]}" >&2
      else
        python3 -m venv "$SERVER_DIR/.venv" >&2
        "$SERVER_DIR/.venv/bin/pip" install -q "${packages[@]}" >&2
      fi
    }
    export BRIDGE_API_KEY="$KEY" WHATSAPP_BRIDGE_URL="http://127.0.0.1:$PORT"
    exec "$SERVER_DIR/.venv/bin/python" "$SERVER_DIR/main.py"
    ;;
  *) sed -n '4,8p' "${BASH_SOURCE[0]}"; exit 2 ;;
esac
