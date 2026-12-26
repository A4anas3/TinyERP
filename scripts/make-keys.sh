#!/usr/bin/env bash
set -euo pipefail

# Generates an RSA-2048 keypair for auth-service JWT signing (D4).
# Usage:
#   ./scripts/make-keys.sh [OUTPUT_DIR] [--force]
# Default OUTPUT_DIR is ./keys (gitignored — never commit private keys).

OUT_DIR="./keys"
FORCE=0

for arg in "$@"; do
  case "$arg" in
    --force|-f)
      FORCE=1
      ;;
    --help|-h)
      cat <<'EOF'
Usage: ./scripts/make-keys.sh [OUTPUT_DIR] [--force]

Generates RSA-2048 private.pem (0600) and public.pem (0644) for auth-service.
Defaults to ./keys relative to the current directory.
Refuses to overwrite existing keys unless --force is specified.
EOF
      exit 0
      ;;
    -*)
      echo "ERROR: Unknown option: $arg" >&2
      exit 2
      ;;
    *)
      OUT_DIR="$arg"
      ;;
  esac
done

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERROR: openssl is required but not installed." >&2
  exit 1
fi

PRIVATE_KEY="${OUT_DIR}/private.pem"
PUBLIC_KEY="${OUT_DIR}/public.pem"

if [[ "$FORCE" -ne 1 ]] && { [[ -e "$PRIVATE_KEY" ]] || [[ -e "$PUBLIC_KEY" ]]; }; then
  echo "ERROR: Key files already exist in ${OUT_DIR}. Re-run with --force to overwrite." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"

umask 077
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$PRIVATE_KEY"
openssl pkey -in "$PRIVATE_KEY" -pubout -out "$PUBLIC_KEY"

chmod 600 "$PRIVATE_KEY"
chmod 644 "$PUBLIC_KEY"

ABS_DIR="$(cd "$OUT_DIR" && pwd)"
echo "Generated RSA-2048 keypair:"
echo "  JWT_PRIVATE_KEY_PATH=${ABS_DIR}/private.pem"
echo "  JWT_PUBLIC_KEY_PATH=${ABS_DIR}/public.pem"
echo "Note: keys/ is gitignored. Never commit private.pem or share it."
