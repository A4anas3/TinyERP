#!/usr/bin/env bash
set -euo pipefail

# One command to validate configs, scripts, both backends, and frontend (D13).
# Does NOT start, stop, or remove any Docker containers.
#
# Usage:
#   ./scripts/check.sh [options]
#
# Options:
#   --fast           Run only shell, Python, and Docker Compose config checks
#   --skip-auth      Skip auth-service Maven tests
#   --skip-app       Skip driving-school Maven tests
#   --skip-frontend  Skip frontend lint/build
#   --offline        Pass -o (offline mode) to Maven
#   --help           Show this help text

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RUN_AUTH=1
RUN_APP=1
RUN_FRONTEND=1
MVN_OFFLINE=""

for arg in "$@"; do
  case "$arg" in
    --fast)
      RUN_AUTH=0
      RUN_APP=0
      RUN_FRONTEND=0
      ;;
    --skip-auth)
      RUN_AUTH=0
      ;;
    --skip-app)
      RUN_APP=0
      ;;
    --skip-frontend)
      RUN_FRONTEND=0
      ;;
    --offline)
      MVN_OFFLINE="-o"
      ;;
    --help|-h)
      sed -n '3,16p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $arg" >&2
      exit 2
      ;;
  esac
done

PASSED=()
FAILED=()
SKIPPED=()

run_step() {
  local name="$1"
  shift
  echo ""
  echo "==> ${name}"
  if "$@"; then
    echo "[PASS] ${name}"
    PASSED+=("$name")
  else
    echo "[FAIL] ${name}" >&2
    FAILED+=("$name")
  fi
}

skip_step() {
  local name="$1"
  local reason="$2"
  echo ""
  echo "==> ${name}"
  echo "[SKIP] ${name}: ${reason}"
  SKIPPED+=("${name} (${reason})")
}

check_scripts_syntax() {
  local sh_files=()
  local bash_files=()
  [[ -f docker/init-db.sh ]] && sh_files+=(docker/init-db.sh)
  for f in scripts/*.sh; do
    [[ -f "$f" ]] && bash_files+=("$f")
  done
  if (( ${#sh_files[@]} > 0 )); then
    sh -n "${sh_files[@]}"
  fi
  if (( ${#bash_files[@]} > 0 )); then
    bash -n "${bash_files[@]}"
  fi
  if command -v python3 >/dev/null 2>&1; then
    local pycache_dir
    pycache_dir="$(mktemp -d)"
    for f in scripts/*.py; do
      [[ -f "$f" ]] && PYTHONPYCACHEPREFIX="$pycache_dir" python3 -m py_compile "$f"
    done
    rm -rf "$pycache_dir"
  fi
}

check_compose_config() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "docker CLI not found" >&2
    return 1
  fi
  if [[ -f .env ]]; then
    docker compose --profile dev config -q
  else
    # Validate Compose syntax without requiring a local .env or touching running containers.
    DB_USERNAME=check_user \
    DB_PASSWORD=check_pass \
    STORAGE_SIGNING_SECRET=check-placeholder-signing-secret-min-32-chars \
      docker compose --profile dev config -q
  fi
}

check_auth_service() {
  (cd auth-service && ./mvnw -B ${MVN_OFFLINE} test)
}

check_driving_school() {
  (cd driving-school && mvn -B ${MVN_OFFLINE} test)
}

check_frontend() {
  (
    cd frontend
    if node -e 'const p = require("./package.json"); process.exit(p.scripts && p.scripts.lint ? 0 : 1);'; then
      npm run lint
    else
      echo "No lint script in frontend/package.json — skipping lint."
    fi
    npm run build
  )
}

# 1. Static script & Compose validation (always runs)
run_step "Shell and Python syntax checks" check_scripts_syntax
if command -v docker >/dev/null 2>&1; then
  run_step "Docker Compose config validation" check_compose_config
else
  skip_step "Docker Compose config validation" "docker not installed"
fi

# 2. auth-service tests
if [[ "$RUN_AUTH" -eq 1 ]]; then
  run_step "auth-service build and tests" check_auth_service
else
  skip_step "auth-service build and tests" "skipped by flag"
fi

# 3. driving-school tests
if [[ "$RUN_APP" -eq 1 ]]; then
  if command -v mvn >/dev/null 2>&1; then
    run_step "driving-school build and tests" check_driving_school
  else
    skip_step "driving-school build and tests" "mvn not installed"
  fi
else
  skip_step "driving-school build and tests" "skipped by flag"
fi

# 4. frontend lint & build
if [[ "$RUN_FRONTEND" -eq 0 ]]; then
  skip_step "frontend lint and build" "skipped by flag"
elif [[ ! -f frontend/package.json ]]; then
  skip_step "frontend lint and build" "frontend/package.json not present yet (WP7)"
elif ! command -v npm >/dev/null 2>&1; then
  skip_step "frontend lint and build" "npm not installed"
else
  run_step "frontend lint and build" check_frontend
fi

echo ""
echo "================ Check Summary ================"
echo "Passed:  ${#PASSED[@]}"
echo "Skipped: ${#SKIPPED[@]}"
echo "Failed:  ${#FAILED[@]}"
if (( ${#FAILED[@]} > 0 )); then
  for item in "${FAILED[@]}"; do
    echo "  - FAILED: ${item}" >&2
  done
  exit 1
fi
echo "All executed checks passed."
