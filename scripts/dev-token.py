#!/usr/bin/env python3
"""Generate an HS256 dev/test JWT for driving-school (README section 5.2).

Used only when driving-school runs with AUTH_JWK_SET_URI blank (empty) and
AUTH_HMAC_SECRET set. Never use HS256 dev tokens in production.

Examples:
  openssl rand -hex 32 > /tmp/fg-secret
  TOKEN=$(./scripts/dev-token.py OWNER owner@example.test)
  curl -H "Authorization: Bearer $TOKEN" http://localhost:8211/api/v1/courses

  AUTH_HMAC_SECRET=... ./scripts/dev-token.py LEARNER learner@example.test
  ./scripts/dev-token.py STAFF staff@example.test --secret-file /tmp/fg-secret --ttl 3600
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
import sys
import time
from pathlib import Path

VALID_ROLES = ("OWNER", "STAFF", "INSTRUCTOR", "LEARNER", "PARENT")
DEFAULT_SUB = "11111111-1111-1111-1111-111111111111"
DEFAULT_ISSUER = "http://firstgear.local"
DEFAULT_SECRET_FILE = "/tmp/fg-secret"
DEFAULT_TTL_SECONDS = 28800


def b64url(data: bytes) -> bytes:
    return base64.urlsafe_b64encode(data).rstrip(b"=")


def load_secret(secret_file: str | None) -> bytes:
    if secret_file:
        path = Path(secret_file)
        if not path.is_file():
            raise SystemExit(f"ERROR: Secret file not found: {path}")
        secret = path.read_text(encoding="utf-8").strip()
    elif os.environ.get("AUTH_HMAC_SECRET"):
        secret = os.environ["AUTH_HMAC_SECRET"].strip()
    else:
        env_path = os.environ.get("FIRSTGEAR_SECRET_FILE", DEFAULT_SECRET_FILE)
        path = Path(env_path)
        if not path.is_file():
            raise SystemExit(
                f"ERROR: No signing secret found. Set AUTH_HMAC_SECRET or create {path}:\n"
                f"  openssl rand -hex 32 > {path}"
            )
        secret = path.read_text(encoding="utf-8").strip()

    if not secret:
        raise SystemExit("ERROR: Signing secret is empty.")
    return secret.encode("utf-8")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Mint an HS256 dev/test JWT accepted by driving-school when AUTH_JWK_SET_URI is blank."
    )
    parser.add_argument("role", choices=VALID_ROLES, help="Application role claim value.")
    parser.add_argument("email", help="Email claim value (matched for LEARNER/PARENT/INSTRUCTOR).")
    parser.add_argument(
        "--secret-file",
        default=None,
        help=f"Path to HS256 secret file (default: AUTH_HMAC_SECRET env, else FIRSTGEAR_SECRET_FILE or {DEFAULT_SECRET_FILE}).",
    )
    parser.add_argument(
        "--issuer",
        default=os.environ.get("AUTH_ISSUER", DEFAULT_ISSUER),
        help=f"JWT iss claim; must match driving-school AUTH_ISSUER (default: {DEFAULT_ISSUER}).",
    )
    parser.add_argument(
        "--sub",
        default=DEFAULT_SUB,
        help=f"JWT sub claim (default: {DEFAULT_SUB}).",
    )
    parser.add_argument(
        "--ttl",
        type=int,
        default=DEFAULT_TTL_SECONDS,
        help=f"Token lifetime in seconds (default: {DEFAULT_TTL_SECONDS}).",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    if args.ttl <= 0:
        raise SystemExit("ERROR: --ttl must be positive.")

    email = args.email.strip().lower()
    if "@" not in email:
        raise SystemExit(f"ERROR: Invalid email address: {args.email!r}")

    key = load_secret(args.secret_file)
    now = int(time.time())
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload = b64url(
        json.dumps(
            {
                "iss": args.issuer,
                "sub": args.sub,
                "email": email,
                "roles": [args.role],
                "iat": now,
                "exp": now + args.ttl,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = header + b"." + payload
    signature = b64url(hmac.new(key, signing_input, hashlib.sha256).digest())
    print((signing_input + b"." + signature).decode("ascii"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
