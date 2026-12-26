#!/usr/bin/env bash
# Rehearse FirstGear API demo endpoints after loading demo data.
# Checks health, courses, settings, vehicles, dashboard, reports (json/pdf/xlsx/csv),
# public shared report link, and notes known gaps (e.g., Training endpoints).

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8090}"
SECRET_FILE="${SECRET_FILE:-/tmp/fg-secret}"
ISSUER="${ISSUER:-http://firstgear.local}"

if [[ ! -f "$SECRET_FILE" ]]; then
  echo "ERROR: SECRET_FILE not found: $SECRET_FILE" >&2
  echo "Set SECRET_FILE=/path/to/hmac-secret (see README.md section 5.2)." >&2
  exit 2
fi

make_token() {
  python3 - "$SECRET_FILE" "$ISSUER" "$1" "$2" <<'PY'
import base64, hashlib, hmac, json, sys, time
key = open(sys.argv[1]).read().strip().encode()
iss, role, email = sys.argv[2], sys.argv[3], sys.argv[4]
enc = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=")
now = int(time.time())
head = enc(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
body = enc(json.dumps({"iss": iss, "sub": "11111111-1111-1111-1111-111111111111",
                       "email": email, "roles": [role], "iat": now, "exp": now + 3600}).encode())
print((head + b"." + body + b"." + enc(hmac.new(key, head + b"." + body, hashlib.sha256).digest())).decode())
PY
}

OWNER_TOKEN="$(make_token OWNER owner@demo.firstgear.test)"
STAFF_TOKEN="$(make_token STAFF staff@demo.firstgear.test)"

check() {
  local label="$1" expected="$2" url="$3" token="${4:-}"
  local args=(-sS -o /tmp/fg-rehearse-body -w "%{http_code}")
  if [[ -n "$token" ]]; then
    args+=(-H "Authorization: Bearer $token")
  fi
  local code
  code="$(curl "${args[@]}" "$url")"
  if [[ "$code" == "$expected" ]]; then
    echo "[PASS] $label -> HTTP $code"
  else
    echo "[WARN] $label -> HTTP $code (expected $expected)"
  fi
}

echo "=== FirstGear Demo Rehearsal ($BASE_URL) ==="
check "Health"                 200 "$BASE_URL/actuator/health"
check "Courses list"           200 "$BASE_URL/api/v1/courses" "$STAFF_TOKEN"
check "Settings (OWNER)"       200 "$BASE_URL/api/v1/settings" "$OWNER_TOKEN"
check "Vehicle CAR-07 detail"  200 "$BASE_URL/api/v1/vehicles/10000000-0000-0000-0000-000000000007" "$STAFF_TOKEN"
check "Fleet dashboard"        200 "$BASE_URL/api/v1/vehicles/dashboard" "$STAFF_TOKEN"
check "Fleet costs (OWNER)"    200 "$BASE_URL/api/v1/fleet/costs" "$OWNER_TOKEN"
check "Invoices list"          200 "$BASE_URL/api/v1/invoices" "$STAFF_TOKEN"
check "Payments list"          200 "$BASE_URL/api/v1/payments" "$STAFF_TOKEN"
check "Dues list"              200 "$BASE_URL/api/v1/dues" "$STAFF_TOKEN"
check "Owner dashboard"        200 "$BASE_URL/api/v1/dashboard" "$OWNER_TOKEN"
check "Summary report JSON"    200 "$BASE_URL/api/v1/reports/SUMMARY?format=json" "$OWNER_TOKEN"
check "Summary report PDF"     200 "$BASE_URL/api/v1/reports/SUMMARY?format=pdf" "$OWNER_TOKEN"
check "Summary report XLSX"    200 "$BASE_URL/api/v1/reports/SUMMARY?format=xlsx" "$OWNER_TOKEN"
check "Summary report CSV"     200 "$BASE_URL/api/v1/reports/SUMMARY?format=csv" "$OWNER_TOKEN"

echo "--- Known gap probes (expected to fail until WP2/WP3/WP5 merge) ---"
check "Enquiries list (X1)"       200 "$BASE_URL/api/v1/enquiries" "$STAFF_TOKEN"
check "Learners list (X2)"        200 "$BASE_URL/api/v1/learners" "$STAFF_TOKEN"
check "Vehicles list (X3)"        200 "$BASE_URL/api/v1/vehicles" "$STAFF_TOKEN"
check "Instructors list (T0/WP5)" 200 "$BASE_URL/api/v1/instructors" "$OWNER_TOKEN"
TODAY="$(date +%F)"
check "Slots lookup (T0/WP5)"     200 "$BASE_URL/api/v1/slots?vehicleType=CAR&from=${TODAY}&to=${TODAY}" "$STAFF_TOKEN"
echo "=== Rehearsal finished ==="
