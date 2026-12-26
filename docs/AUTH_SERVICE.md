# odoo-Auth-micorservice

Stateless JWT authentication and role-management microservice built with Java 21, Spring Boot 4.2.1, Spring Security 7.2.1, and PostgreSQL 18 — paired with a minimal sample OAuth2 resource server (`order-service`) that demonstrates how downstream services verify tokens without touching the auth database.

This README is the single source of truth for developers and AI agents building a frontend against `auth-service` or integrating another backend service with it. Every endpoint, field name, validation rule, status code, and error message below is derived directly from the source code.

## Table of Contents

- [1. Overview & Architecture](#1-overview--architecture)
  - [What This Project Is / Is Not](#what-this-project-is--is-not)
  - [Architecture Diagram](#architecture-diagram)
  - [Tech Stack (Exact Versions)](#tech-stack-exact-versions)
  - [Folder Structure](#folder-structure)
- [2. Quick Start](#2-quick-start)
  - [Prerequisites](#prerequisites)
  - [Environment Variables](#environment-variables)
  - [Generate RSA Keypair (OpenSSL)](#generate-rsa-keypair-openssl)
  - [Start Docker Compose (PostgreSQL + Optional Mailpit)](#start-docker-compose-postgresql--optional-mailpit)
  - [Run `auth-service` and `order-service`](#run-auth-service-and-order-service)
  - [Create the First `ADMIN` User (SQL)](#create-the-first-admin-user-sql)
  - [Google Cloud Setup (Google Sign-In)](#google-cloud-setup-google-sign-in)
  - [Brevo Setup (Transactional Email)](#brevo-setup-transactional-email)
- [3. How Auth Works End-to-End](#3-how-auth-works-end-to-end)
  - [Signup, Email Verification, and Login](#signup-email-verification-and-login)
  - [Access Token (RS256 JWT)](#access-token-rs256-jwt)
  - [Refresh Token Rotation, Reuse Detection, and Logout](#refresh-token-rotation-reuse-detection-and-logout)
  - [Google Login Flow & Account Linking Rules](#google-login-flow--account-linking-rules)
  - [Forgot Password & Reset Password](#forgot-password--reset-password)
  - [Roles, Admin APIs, Active/Inactive, and Hard Delete](#roles-admin-apis-activeinactive-and-hard-delete)
  - [Rate Limiting](#rate-limiting)
  - [CORS](#cors)
- [4. Full API Reference](#4-full-api-reference)
  - [Base URLs & Conventions](#base-urls--conventions)
  - [Common Error JSON Shape](#common-error-json-shape)
  - [Endpoint Summary Table](#endpoint-summary-table)
  - [Auth Endpoints (`auth-service`)](#auth-endpoints-auth-service)
  - [JWKS & Health Endpoints (`auth-service`)](#jwks--health-endpoints-auth-service)
  - [Admin Endpoints (`auth-service`, `ADMIN` Only)](#admin-endpoints-auth-service-admin-only)
  - [Sample Resource Server Endpoints (`order-service`)](#sample-resource-server-endpoints-order-service)
    - [Removing `order-service` (sample only — safe to delete)](#removing-order-service-sample-only--safe-to-delete)
  - [End-to-End `curl` Walkthrough](#end-to-end-curl-walkthrough)
- [5. Frontend Integration Guide](#5-frontend-integration-guide)
  - [Base URL & Environment Configuration](#base-url--environment-configuration)
  - [Token Storage Trade-Offs](#token-storage-trade-offs)
  - [Attaching `Authorization: Bearer` & Refresh Flow](#attaching-authorization-bearer--refresh-flow)
  - [Required Frontend Routes & Pages](#required-frontend-routes--pages)
  - [Google Sign-In Integration](#google-sign-in-integration)
  - [Role-Based UI Gating & Admin Screens Mapping](#role-based-ui-gating--admin-screens-mapping)
  - [Framework-Neutral Fetch + Single-Flight Refresh Example](#framework-neutral-fetch--single-flight-refresh-example)
- [6. Other-Service Integration Guide](#6-other-service-integration-guide)
  - [How Resource Servers Verify Tokens](#how-resource-servers-verify-tokens)
  - [Environment Variables for Downstream Services](#environment-variables-for-downstream-services)
  - [Minimal `application.yml`](#minimal-applicationyml)
  - [Minimal Security & JWT Config (from `order-service`)](#minimal-security--jwt-config-from-order-service)
  - [Integration Rules & Revocation Window](#integration-rules--revocation-window)
- [7. Database Schema Summary](#7-database-schema-summary)
- [8. Security Notes](#8-security-notes)
- [9. Testing](#9-testing)
- [10. Troubleshooting](#10-troubleshooting)
- [11. For AI Agents Working in This Repo](#11-for-ai-agents-working-in-this-repo)
  - [Where Code Lives per Feature](#where-code-lives-per-feature)
  - [How to Add an Endpoint Following Existing Patterns](#how-to-add-an-endpoint-following-existing-patterns)
  - [Do-Not-Break Rules](#do-not-break-rules)
- [12. Differences Between `prompts/SPEC.md` and Actual Code](#12-differences-between-promptsspecmd-and-actual-code)

---

## 1. Overview & Architecture

### What This Project Is / Is Not

**This project IS:**
- A standalone, stateless JWT authentication and authorization microservice (`auth-service`, default port `8081`) — conceptually similar to Supabase Auth.
- Email/password signup, email verification, resend verification, login, forgot/reset password.
- Google Sign-In via OIDC ID token verification (with safe account linking).
- 15-minute RS256 access tokens + 7-day SHA-256-hashed rotating refresh tokens with reuse detection + logout.
- Role management (`USER`, `ADMIN`) and admin user lifecycle APIs (list with filter/pagination, inspect, activate/deactivate, permanent hard delete).
- Public key publication at `GET /.well-known/jwks.json`.
- A minimal sample OAuth2 resource server (`order-service`, default port `8082`) showing how other microservices verify JWTs via JWKS.

**This project IS NOT:**
- A business-logic backend (no tenants, orders domain, billing, profiles, avatars, or custom user metadata). `order-service` returns hardcoded sample orders purely to demonstrate JWT validation.
- A cookie-based or server-session auth server (no `HttpSession`, no cookies, CSRF disabled).
- A multi-provider OAuth broker (Google is the **only** OAuth provider; no GitHub/Apple/etc. and no Authorization Code redirect flow on the backend).
- An admin-UI application or self-service super-admin backdoor (the first `ADMIN` is granted via SQL).

### Architecture Diagram

```text
+----------------------------------+        ID token (credential)        +-------------------------------+
|  Frontend / SPA / Mobile Client  | <---------------------------------> |  Google Identity Services     |
+----------------------------------+                                     |  (accounts.google.com)        |
   |                           |                                         +-------------------------------+
   | 1) Signup / Login         | 3) API calls with
   |    Google / Refresh       |    Authorization: Bearer <accessToken>
   |    Logout / Email / Admin |
   v                           v
+-------------------------------+        +-----------------------------------+
|  auth-service (:8081)         |        |  order-service (:8082)            |
|  - Signs RS256 JWTs (15 min)  | <----- |  (or any other microservice)      |
|  - Publishes public JWKS at   |  2) Fetch & cache public keys              |
|    GET /.well-known/jwks.json |     via AUTH_JWK_SET_URI (no DB access,    |
|  - Validates own JWTs for     |     no per-request call to auth-service)   |
|    /auth/me and /admin/**     |        +-----------------------------------+
+-------------------------------+
   |            |             |
   | JPA/Flyway | @Async SMTP | Verify Google ID token
   v            v             v
+-------------+ +-------------+ +--------------------------------------+
| PostgreSQL  | | Brevo SMTP  | | Google JWKS                          |
| 18 (:5432)  | | (:587) or   | | https://www.googleapis.com/          |
| (auth DB —  | | Mailpit     | | oauth2/v3/certs (cached 15 min)      |
| auth-service| | (:1025 dev) | +--------------------------------------+
| ONLY)       | +-------------+
+-------------+
```

**Core boundary:** Only `auth-service` connects to PostgreSQL. Other services (`order-service` and any future microservices) verify RS256 JWT signatures locally using the public key fetched and cached from `/.well-known/jwks.json`, verify `iss` and `exp`, and convert the `roles` claim into `ROLE_*` authorities.

### Tech Stack (Exact Versions)

Versions come directly from `auth-service/pom.xml`, `order-service/pom.xml`, `docker-compose.yml`, and resolved Maven dependencies:

| Component | Version | Where Used |
| --- | --- | --- |
| Java | `21` | Both services |
| Spring Boot (`spring-boot-starter-parent`) | `4.2.1` | Both services (`0.1.0-SNAPSHOT`) |
| Spring Security (`spring-security-core`, `oauth2-resource-server`, `oauth2-jose`) | `7.2.1` | Both services |
| Nimbus JOSE+JWT (`nimbus-jose-jwt`) | `10.9.1` | Both services (RS256 signing, JWKS, decoding) |
| Jackson 3 (`tools.jackson.core:jackson-core`) | `3.1.9` | Both services (`tools.jackson.databind.ObjectMapper`) |
| Hibernate ORM (`hibernate-core`) | `7.4.18.Final` | `auth-service` |
| Jakarta Validation API (`jakarta.validation-api`) | `3.1.1` | `auth-service` |
| Flyway (`flyway-core` + `flyway-database-postgresql`) | `12.11.0` | `auth-service` |
| PostgreSQL JDBC Driver (`org.postgresql:postgresql`) | `42.7.15` | `auth-service` (runtime) |
| PostgreSQL (Docker image) | `postgres:18-alpine` | `docker-compose.yml` & Testcontainers |
| Mailpit (Docker image, `dev` profile) | `axllent/mailpit:v1.35.1` | `docker-compose.yml` |
| Brevo SMTP (production mail relay) | SMTP/STARTTLS (`587`) | `auth-service` (`spring-boot-starter-mail`) |
| Password hashing | BCrypt (strength `12`) | `auth-service` (`BCryptPasswordEncoder(12)`) |
| Testcontainers (`testcontainers`, `junit-jupiter`, `postgresql`) | `2.0.5` | `auth-service` tests |
| Maven | Maven Wrapper (`./mvnw`) | Both services |

**Spring Boot 4 modular starters used:**
- Both services: `spring-boot-starter-webmvc`, `spring-boot-starter-security`, `spring-boot-starter-security-oauth2-resource-server`, `spring-boot-starter-actuator`, `spring-boot-starter-webmvc-test` (test).
- `auth-service` only: `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `spring-boot-starter-flyway`, `flyway-database-postgresql`, `postgresql`, `spring-boot-starter-mail`, `spring-boot-starter-test` (test), `spring-boot-testcontainers` (test), `testcontainers-junit-jupiter` (test), `testcontainers-postgresql` (test).

### Folder Structure

```text
odoo-Auth-micorservice/
├── .env.example                            # Placeholder env vars for both services
├── .gitignore
├── README.md                               # This document
├── docker-compose.yml                      # PostgreSQL 18 + optional Mailpit (profile: dev)
├── prompts/                                # Original spec & step prompts (reference only)
│   ├── SPEC.md
│   └── step-01-setup-migration.md ... step-10-readme-api-docs.md
├── auth-service/
│   ├── mvnw, mvnw.cmd, .mvn/
│   ├── pom.xml                             # Spring Boot 4.2.1, Java 21
│   └── src/
│       ├── main/java/com/odoo/auth/
│       │   ├── AuthServiceApplication.java # @SpringBootApplication, @EnableAsync
│       │   ├── auth/
│       │   │   ├── controller/AuthController.java
│       │   │   ├── service/AuthService.java
│       │   │   └── dto/                    # SignupRequest, LoginRequest, GoogleLoginRequest,
│       │   │                               # RefreshTokenRequest, LogoutRequest, VerifyEmailRequest,
│       │   │                               # ResendVerificationRequest, ForgotPasswordRequest,
│       │   │                               # ResetPasswordRequest, TokenResponse, UserResponse,
│       │   │                               # MessageResponse, MaxUtf8Bytes, MaxUtf8BytesValidator
│       │   ├── admin/
│       │   │   ├── controller/             # AdminRoleController, AdminUserController
│       │   │   ├── service/                # AdminRoleService, AdminUserService
│       │   │   └── dto/                    # RoleAssignmentRequest, UserStatusRequest,
│       │   │                               # UserRolesResponse, AdminUserPageResponse
│       │   ├── user/
│       │   │   ├── entity/                 # User, Role, OAuthAccount
│       │   │   └── repository/             # UserRepository, RoleRepository, OAuthAccountRepository
│       │   ├── token/
│       │   │   ├── entity/                 # RefreshToken, EmailToken, EmailTokenType
│       │   │   ├── repository/             # RefreshTokenRepository, EmailTokenRepository
│       │   │   └── service/                # RefreshTokenService, RefreshTokenRevocationService,
│       │   │                               # EmailTokenService
│       │   ├── email/
│       │   │   └── service/                # EmailSender, BrevoSmtpEmailSender
│       │   ├── security/                   # SecurityConfig, JwtConfig, JwtTokenService,
│       │   │                               # JwksController, JwtRoleAuthenticationConverter,
│       │   │                               # JsonSecurityErrorHandlers, RateLimitFilter,
│       │   │                               # RsaKeyLoader, GoogleIdTokenVerifier,
│       │   │                               # GoogleJwtIdTokenVerifier
│       │   ├── config/                     # JwtProperties, AppGoogleProperties, AppMailProperties,
│       │   │                               # AppSecurityProperties, MailConfig
│       │   └── exception/                  # ApiErrorResponse, GlobalExceptionHandler,
│       │                                   # BadRequestException, ConflictException,
│       │                                   # EmailAlreadyExistsException, EmailNotVerifiedException,
│       │                                   # AccountDisabledException, InvalidCredentialsException,
│       │                                   # ResourceNotFoundException
│       ├── main/resources/
│       │   ├── application.yml
│       │   └── db/migration/V1__init.sql
│       └── test/java/com/odoo/auth/
│           ├── AdminRoleIntegrationTest.java
│           ├── AdminUserIntegrationTest.java
│           ├── AuthFlowIntegrationTest.java
│           ├── EmailVerificationAndResetIntegrationTest.java
│           ├── GoogleLoginIntegrationTest.java
│           ├── RateLimitIntegrationTest.java
│           ├── RefreshAndLogoutIntegrationTest.java
│           └── support/                    # AbstractIntegrationTest, CapturingEmailSender,
│                                           # StubGoogleIdTokenVerifier
└── order-service/
    ├── mvnw, mvnw.cmd, .mvn/
    ├── pom.xml                             # Spring Boot 4.2.1, Java 21 (no DB/JPA/Flyway/mail)
    └── src/
        ├── main/java/com/odoo/order/
        │   ├── OrderServiceApplication.java
        │   ├── order/
        │   │   ├── controller/OrderController.java
        │   │   └── dto/                    # PingResponse, OrdersResponse, OrderSummary, CallerIdentity
        │   ├── security/                   # SecurityConfig, JwtConfig,
        │   │                               # JwtRoleAuthenticationConverter, JsonSecurityErrorHandlers
        │   ├── config/AuthProperties.java
        │   └── exception/                  # ApiErrorResponse, GlobalExceptionHandler
        ├── main/resources/application.yml
        └── test/java/com/odoo/order/
            └── OrderServiceSecurityTest.java
```

---

## 2. Quick Start

### Prerequisites

- **Java 21** (JDK)
- **Docker** and **Docker Compose** (for PostgreSQL 18, optional Mailpit, and `auth-service` Testcontainers tests)
- **OpenSSL** (to generate the RSA-2048 keypair)
- No global Maven installation needed — both services include `./mvnw`

### Environment Variables

Copy `.env.example` to `.env` and fill in your values. Never commit `.env` or any private key file.

| Variable | Service | Required? | Default | Example Placeholder / Notes |
| --- | --- | --- | --- | --- |
| `DB_URL` | `auth-service` | Yes | — | `jdbc:postgresql://localhost:5432/auth_db` |
| `DB_USERNAME` | `auth-service`, Compose | Yes | — | `your_db_username` (Compose fails if unset) |
| `DB_PASSWORD` | `auth-service`, Compose | Yes | — | `your_db_password` (Compose fails if unset) |
| `POSTGRES_DB` | Compose | No | `auth_db` | `auth_db` (must match DB name in `DB_URL`) |
| `JWT_ISSUER` | `auth-service` | Yes | `http://localhost:8081` | `http://localhost:8081` (written to JWT `iss` claim) |
| `JWT_KID` | `auth-service` | Yes | `auth-key-1` | `auth-key-1` (JWT header `kid` & JWKS key ID) |
| `JWT_PRIVATE_KEY_PATH` | `auth-service` | Yes | — | `/abs/path/to/keys/private.pem` (PKCS#8 PEM RSA private key; startup fails if missing/invalid) |
| `JWT_PUBLIC_KEY_PATH` | `auth-service` | Yes | — | `/abs/path/to/keys/public.pem` (X.509 SPKI PEM RSA public key; modulus must match private key) |
| `GOOGLE_CLIENT_ID` | `auth-service` | For Google login | `""` (empty) | `your-google-client-id.apps.googleusercontent.com` (expected `aud`; if blank, all Google logins return `401`) |
| `FRONTEND_URL` | `auth-service` | Yes | `http://localhost:3000` | `http://localhost:3000` (sole CORS origin & base URL for email links; cannot be blank or `*`) |
| `BREVO_SMTP_HOST` | `auth-service` | For email | `""` (empty) | `smtp-relay.brevo.com` (or `localhost` for Mailpit) |
| `BREVO_SMTP_PORT` | `auth-service` | No | `587` | `587` (Brevo STARTTLS) or `1025` (Mailpit) |
| `BREVO_SMTP_USERNAME` | `auth-service` | For Brevo | `""` (empty) | `your_brevo_smtp_username` (leave blank for Mailpit; SMTP auth is auto-disabled when blank) |
| `BREVO_SMTP_PASSWORD` | `auth-service` | For Brevo | `""` (empty) | `your_brevo_smtp_password` (Brevo SMTP key; leave blank for Mailpit) |
| `MAIL_FROM` | `auth-service` | For email | `""` (empty) | `no-reply@example.com` (must be a verified sender in Brevo) |
| `AUTH_JWK_SET_URI` | `order-service` | Yes | — | `http://localhost:8081/.well-known/jwks.json` (must be absolute `http`/`https` URL; startup fails if blank/invalid) |
| `AUTH_ISSUER` | `order-service` | Yes | — | `http://localhost:8081` (must match `JWT_ISSUER` **exactly**; startup fails if blank) |
| `SERVER_PORT` | Both (per service) | No | `8081` / `8082` | Leave commented out when sharing one `.env`; `auth-service` defaults to `8081`, `order-service` to `8082` |

**Optional Spring relaxed-binding overrides (not in `.env.example`):**

| Env Var | YAML Property | Default | Notes |
| --- | --- | --- | --- |
| `APP_SECURITY_TRUST_FORWARDED_FOR` | `app.security.trust-forwarded-for` | `false` | Set `true` **only** behind a trusted reverse proxy that strips/overwrites client `X-Forwarded-For` headers |
| `APP_SECURITY_RATE_LIMIT_REQUESTS_PER_MINUTE` | `app.security.rate-limit.requests-per-minute` | `5` | Shared per-IP requests/min limit; must be positive |

### Generate RSA Keypair (OpenSSL)

`auth-service` loads a **PKCS#8 PEM** RSA private key and an **X.509 SubjectPublicKeyInfo PEM** RSA public key at startup (`RsaKeyLoader`). It fails fast if either file is missing, unreadable, malformed, or if their moduli do not match. `keys/` is already in `.gitignore`.

```bash
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out keys/private.pem
openssl pkey -in keys/private.pem -pubout -out keys/public.pem
chmod 600 keys/private.pem
```

Never commit `keys/private.pem`, `*.pem`, or `*.key` files. Use absolute paths in production or when launching Maven from inside `auth-service/`.

### Start Docker Compose (PostgreSQL + Optional Mailpit)

```bash
cp .env.example .env
# Edit .env and set DB_USERNAME and DB_PASSWORD (and MAIL_FROM, etc.)

# PostgreSQL 18 only
docker compose up -d

# PostgreSQL 18 + Mailpit dev email server (SMTP :1025, Web UI http://localhost:8025)
docker compose --profile dev up -d
```

For local email testing with Mailpit, use these values in `.env`:

```env
BREVO_SMTP_HOST=localhost
BREVO_SMTP_PORT=1025
BREVO_SMTP_USERNAME=
BREVO_SMTP_PASSWORD=
MAIL_FROM=no-reply@example.local
```

When `BREVO_SMTP_USERNAME` is blank, `MailConfig` logs a warning and sets `mail.smtp.auth=false` so unauthenticated local Mailpit works without changing `application.yml`.

### Run `auth-service` and `order-service`

**Terminal 1 — `auth-service` (`http://localhost:8081`):**

```bash
# Run from the repository root
set -a && source .env && set +a
export JWT_PRIVATE_KEY_PATH="$(pwd)/keys/private.pem"
export JWT_PUBLIC_KEY_PATH="$(pwd)/keys/public.pem"
(cd auth-service && ./mvnw spring-boot:run)
```

Flyway runs `V1__init.sql` automatically on startup, creates all 6 tables, and seeds the `USER` and `ADMIN` roles. Hibernate uses `ddl-auto: validate` and fails fast if the schema does not match the entities.

**Terminal 2 — `order-service` (`http://localhost:8082`):**

```bash
# Run from the repository root
set -a && source .env && set +a
(cd order-service && ./mvnw spring-boot:run)
```

If you uncommented `SERVER_PORT=8081` in `.env`, override it explicitly when starting `order-service`:

```bash
SERVER_PORT=8082 ./mvnw spring-boot:run
```

Quick smoke check:

```bash
curl -sS http://localhost:8081/actuator/health
curl -sS http://localhost:8081/.well-known/jwks.json
curl -sS http://localhost:8082/public/ping
```

### Create the First `ADMIN` User (SQL)

There is intentionally **no** hardcoded admin password or backdoor promotion endpoint.

1. Sign up normally via `POST /auth/signup` (e.g., `admin@example.com`).
2. Verify the email using the link in Mailpit (`http://localhost:8025`) or your inbox (`POST /auth/verify-email`).
3. Grant the `ADMIN` role directly in PostgreSQL:

```bash
set -a && source .env && set +a
docker compose exec postgres psql -U "$DB_USERNAME" -d "${POSTGRES_DB:-auth_db}"
```

```sql
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'ADMIN'
WHERE u.email = 'admin@example.com'
ON CONFLICT (user_id, role_id) DO NOTHING;
```

4. Call `POST /auth/login` (or `POST /auth/refresh`) to receive a new access token containing `"ADMIN"` in the `roles` claim. Existing access tokens are stateless and still reflect the old roles until they expire (max 15 minutes).

### Google Cloud Setup (Google Sign-In)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → OAuth consent screen**, configure the app (External or Internal), app name, support email, and scopes (`openid`, `email`, `profile`).
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
4. Choose **Application type: Web application**.
5. Under **Authorized JavaScript origins**, add your `FRONTEND_URL` (e.g., `http://localhost:3000`). Do not leave a trailing slash.
6. Copy the **Client ID** (`*.apps.googleusercontent.com`) and set `GOOGLE_CLIENT_ID` in `.env`.
   - **No client secret is needed or used**, because the frontend obtains an OIDC ID token directly from Google Identity Services and `auth-service` verifies it locally against Google's public JWKS.
7. Configure your frontend's Google Sign-In button with the **exact same** Client ID and POST the returned `credential` (ID token) to `POST /auth/google` as `{ "idToken": "<google-id-token>" }`.

### Brevo Setup (Transactional Email)

1. Create a [Brevo](https://www.brevo.com/) account.
2. Go to **Senders, Domains & Dedicated IPs** and verify the sender email address (or domain via DNS) that you will use as `MAIL_FROM`.
3. Go to **SMTP & API → SMTP** and generate an **SMTP key**.
   - Use the **SMTP key** as `BREVO_SMTP_PASSWORD` (it is **not** your Brevo login password and **not** a v3 API key).
   - Use the **Login** email shown on that SMTP page as `BREVO_SMTP_USERNAME`.
4. Set these variables in `.env`:

```env
BREVO_SMTP_HOST=smtp-relay.brevo.com
BREVO_SMTP_PORT=587
BREVO_SMTP_USERNAME=<your-brevo-smtp-login>
BREVO_SMTP_PASSWORD=<your-brevo-smtp-key>
MAIL_FROM=<your-verified-sender@example.com>
```

---

## 3. How Auth Works End-to-End

### Signup, Email Verification, and Login

```text
POST /auth/signup ──► user saved (email lowercased, BCrypt(12), email_verified=false,
                      enabled=true, role=["USER"]) + VERIFY_EMAIL token (24h, SHA-256)
                      ──► @Async email sent AFTER DB commit:
                          ${FRONTEND_URL}/verify-email?token=<url-encoded-raw-token>
                      ──► returns 201 UserResponse

POST /auth/verify-email ──► locks token row (PESSIMISTIC_WRITE), checks type=VERIFY_EMAIL,
                            used_at IS NULL, expires_at > now; marks used_at=now
                            and sets users.email_verified=true
                        ──► returns 200 MessageResponse

POST /auth/login ──► 1. email trimmed & lowercased; password UTF-8 bytes <= 72 checked
                     2. user lookup (if missing or passwordless: runs dummy BCrypt
                        check to equalize timing, then returns 401)
                     3. BCrypt password match (wrong password -> 401)
                     4. enabled == false -> 403 "Account is disabled."
                     5. email_verified == false -> 403 "Email address is not verified."
                     6. issues 15-min RS256 accessToken + 7-day refreshToken -> 200 TokenResponse
```

- **Unverified login is blocked** with `403 Forbidden` (only after the password matches — wrong passwords always return `401 Unauthorized` so callers cannot probe account status without the password).
- **Resend verification** (`POST /auth/resend-verification`) always returns the exact same `200 OK` message whether the email exists, is already verified, or is disabled. Only if the user exists, is enabled, and is not verified does it invalidate all previous unused `VERIFY_EMAIL` tokens, create a new 24-hour token, and send the email asynchronously.
- **Email delivery failures** never roll back signup and never leak whether an account exists; `BrevoSmtpEmailSender` catches exceptions, redacts the raw token and link from error messages, and logs only the failure class/sanitized text.
- **Verify-email nuance:** `POST /auth/verify-email` checks only the `VERIFY_EMAIL` token validity — unlike `reset-password`, it does not check `user.isEnabled()`. A disabled user still cannot log in or refresh even after verifying.
- **Token uniqueness per type:** issuing a new `VERIFY_EMAIL` token invalidates older unused `VERIFY_EMAIL` tokens (sets `used_at = now`) without affecting `RESET_PASSWORD` tokens, and vice versa.

### Access Token (RS256 JWT)

Access tokens are self-contained JWS compact serializations signed with **RS256** and valid for **15 minutes** (`expiresIn: 900` seconds).

**JWS Header:**

| Header | Value / Example | Purpose |
| --- | --- | --- |
| `alg` | `"RS256"` | RSA PKCS#1 v1.5 + SHA-256 signature |
| `typ` | `"JWT"` | Token type |
| `kid` | Value of `JWT_KID` (default `"auth-key-1"`) | Key ID used by resource servers to select the matching public key in JWKS |

**JWT Payload Claims:**

| Claim | Type | Value / Example | Notes |
| --- | --- | --- | --- |
| `iss` | `string` | Value of `JWT_ISSUER` (e.g., `"http://localhost:8081"`) | Validated exactly by `auth-service` and downstream services |
| `sub` | `string` | User UUID (e.g., `"550e8400-e29b-41d4-a716-446655440000"`) | Canonical user identifier |
| `email` | `string` | Lowercase email (e.g., `"alice@example.com"`) | User email at issuance time |
| `roles` | `string[]` | Sorted role names without `ROLE_` prefix (e.g., `["ADMIN", "USER"]`) | Mapped to `ROLE_<name>` authorities by `JwtRoleAuthenticationConverter` |
| `iat` | `number` | Unix epoch seconds | Issued-at timestamp |
| `exp` | `number` | Unix epoch seconds (`iat + 900`) | Expiry timestamp (15 minutes) |

**Usage on protected APIs:**

```http
Authorization: Bearer <accessToken>
```

### Refresh Token Rotation, Reuse Detection, and Logout

- Generated with `SecureRandom` (**32 random bytes**), encoded as Base64URL without padding (~43 chars).
- TTL is **7 days**.
- Only the **SHA-256 hex digest** (64 chars) is stored in `refresh_tokens.token_hash`. Raw refresh tokens are never persisted or logged.
- **Rotation on every refresh (`POST /auth/refresh`):**
  1. Acquires a `PESSIMISTIC_WRITE` row lock on the `refresh_tokens` row (`SELECT ... FOR UPDATE`), so two concurrent refreshes cannot both redeem the same token.
  2. If the token is blank, >512 chars, or not found → `401 "Invalid or expired refresh token."`.
  3. **Reuse detection:** if `revoked == true` (even if the token also happens to be past `expires_at`), the first transaction finishes cleanly and releases the row lock, then `RefreshTokenRevocationService.revokeAllForUser(userId)` runs in a separate `REQUIRES_NEW` transaction to revoke **ALL** active refresh tokens for that user, and the request returns `401 "Invalid or expired refresh token."`. The revocation commits even though the HTTP call fails with `401`.
  4. If `expires_at <= now` (and not revoked) → `401 "Invalid or expired refresh token."` (does not revoke other sessions).
  5. Reloads the user and their **current roles** from PostgreSQL (so newly granted/revoked roles take effect immediately on refresh).
  6. If user was deleted → `401`; if `enabled == false` → `403 "Account is disabled."`.
  7. Marks the old token `revoked = true`, inserts a brand-new refresh token, and issues a new 15-minute access token.
- **Critical frontend rule:** always overwrite the stored `refreshToken` with the newest value returned by `/auth/login`, `/auth/google`, or `/auth/refresh`. **Never retry with an old refresh token** — doing so triggers reuse detection and logs out **every** session/device for that user.
- **Logout (`POST /auth/logout`):** requires `{ "refreshToken": "..." }`, hashes it, and sets `revoked = true` if found and active. Always returns `204 No Content` (idempotent — does not reveal whether the token existed or was already revoked). Already-issued access tokens are stateless JWTs and remain valid until `exp`.

### Google Login Flow & Account Linking Rules

1. The frontend uses Google Identity Services (One Tap or Sign In with Google button) configured with `GOOGLE_CLIENT_ID` to obtain an **ID token** (`credential`).
2. The frontend posts `{ "idToken": "<google-id-token>" }` to `POST /auth/google`.
3. `GoogleJwtIdTokenVerifier` validates the ID token (without holding a DB connection):
   - `GOOGLE_CLIENT_ID` must be configured (if blank, rejects with `401`).
   - Length must be non-blank and `<= 8192` chars.
   - RS256 signature verified against `https://www.googleapis.com/oauth2/v3/certs` (cached **15 minutes**, refresh timeout 10s, rate-limited, 3s HTTP connect/read timeout, max 50 KB JWKS).
   - `exp` must be present and valid (30-second clock skew tolerance).
   - `iss` must be `"accounts.google.com"` or `"https://accounts.google.com"`.
   - `aud` must contain `GOOGLE_CLIENT_ID`.
   - `sub` and `email` must be non-blank strings (`<= 255` chars); `email` is lowercased. `name` is optional and truncated to `150` chars if longer (surrogate-safe).
   - `email_verified` must be boolean `true` (otherwise `403 "Email address is not verified."`).
4. `AuthService.resolveOrCreateGoogleUserAndIssueRefresh` resolves the user (retrying up to 3 times on concurrent PostgreSQL unique-constraint violations `23505`):
   - **Case 1 — Existing OAuth link by `(provider = 'google', provider_user_id = sub)`:**
     - Matches even if the user changed their Google email address.
     - If `enabled == false` → `403 "Account is disabled."`.
     - Otherwise issues fresh access + refresh tokens.
   - **Case 2 — Existing user by lowercase `email` (no matching `(google, sub)` link yet):**
     - If `enabled == false` → `403 "Account is disabled."`.
     - If already linked to a **different** Google `sub` → `409 "This account is already linked to a different Google account."`.
     - **If existing account is UNVERIFIED (`email_verified == false`):** to prevent pre-account takeover attacks, `auth-service` **wipes `password_hash = null`**, sets `email_verified = true`, links `(google, sub)`, **revokes all existing refresh tokens**, and then issues a fresh token pair. (The attacker's unverified password no longer works; the user signs in via Google or sets a new password via forgot-password.)
     - **If existing account is VERIFIED (`email_verified == true`):** preserves `password_hash`, links `(google, sub)`, and issues a fresh token pair (user can now sign in with either password or Google).
   - **Case 3 — No matching link or email:**
     - Creates a new user with `password_hash = null`, `email_verified = true`, `enabled = true`, role `["USER"]`, and inserts the `oauth_accounts` link, then issues a fresh token pair.

> Note: `POST /auth/google` is **not** subject to `RateLimitFilter`.

### Forgot Password & Reset Password

- **`POST /auth/forgot-password`:** always returns the same `200 OK` message regardless of whether the email exists or is disabled. If the user exists and `enabled == true`, invalidates older unused `RESET_PASSWORD` tokens, creates a new **15-minute** single-use token (SHA-256 hashed), and emails `${FRONTEND_URL}/reset-password?token=<url-encoded-raw-token>` asynchronously. (Works for passwordless Google users too, allowing them to add a password.)
- **`POST /auth/reset-password`:** validates `newPassword` (`8` chars min, `72` UTF-8 bytes max), locks and consumes the `RESET_PASSWORD` token (`PESSIMISTIC_WRITE`), checks `user.isEnabled()` (if disabled, returns `400 "Invalid or expired token."` so token/account state isn't leaked), sets the new BCrypt(12) `password_hash`, sets `email_verified = true`, and **revokes all refresh tokens** for that user in the same database transaction.

### Roles, Admin APIs, Active/Inactive, and Hard Delete

- Two roles are seeded in Flyway `V1__init.sql`: **`USER`** and **`ADMIN`**.
- Role names never carry a `ROLE_` prefix in the database, API request/response bodies, or JWT `roles` claim. Both services convert each entry into a `SimpleGrantedAuthority("ROLE_" + role)` for Spring Security (`hasRole("ADMIN")`).
- Users can hold multiple roles (e.g., `["ADMIN", "USER"]`). New signups and new Google users always receive `["USER"]`.
- All `/admin/**` endpoints require **both** security filter chain rule `.hasRole("ADMIN")` and `@PreAuthorize("hasRole('ADMIN')")` on controller and service classes.
- **Role grant/revoke (`POST /admin/users/{id}/roles`, `DELETE /admin/users/{id}/roles/{role}`):** accept `USER` or `ADMIN` (case-insensitive, trimmed, no `ROLE_` prefix). Both are idempotent. Admins **cannot remove their own `ADMIN` role** (`409`). Changes take effect on the user's next login or refresh.
- **Deactivate / reactivate (`PATCH /admin/users/{id}/status`):** reversible. Idempotent when the requested state already matches. Setting `enabled: false` immediately revokes all refresh tokens for the user in the same transaction; password login, Google login, refresh, and `auth-service`'s `GET /auth/me` immediately fail with `403`. Already-issued stateless access tokens remain valid on downstream services like `order-service` until `exp` (up to 15 min). Reactivating (`enabled: true`) leaves old refresh tokens revoked, so the user must sign in again. Admins **cannot deactivate their own account** (`409`).
- **Hard delete (`DELETE /admin/users/{id}`):** **permanent, no undo.** Deletes the `users` row; PostgreSQL `ON DELETE CASCADE` removes `user_roles`, `oauth_accounts`, `refresh_tokens`, and `email_tokens`. Admins **cannot delete their own account** (`409`), though deleting *another* admin is permitted. `GET /auth/me` immediately returns `401` for a deleted user; downstream services accept the old JWT until `exp` (up to 15 min). Re-signing up or using Google with the same email creates a brand-new account with a new UUID.

### Rate Limiting

`RateLimitFilter` runs **after `CorsFilter`** (so `429` responses still carry CORS headers for `FRONTEND_URL`) and **before authentication/controllers**:

- **Exact limit:** **5 requests per minute per client IP** in a **SINGLE SHARED sliding-window bucket** across these four `POST` endpoints combined:
  - `POST /auth/signup`
  - `POST /auth/login`
  - `POST /auth/forgot-password`
  - `POST /auth/resend-verification`
  - Example: 3 calls to `/auth/login` + 2 calls to `/auth/forgot-password` within 60 seconds from the same IP exhausts the bucket; the very next call to `/auth/signup` or `/auth/resend-verification` returns **`429 Too Many Requests`**.
- **Endpoints NOT rate-limited:** `POST /auth/verify-email`, `POST /auth/reset-password`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /.well-known/jwks.json`, `/admin/**`, `/actuator/health`, and all `order-service` endpoints.
- **Response when exceeded:** HTTP `429`, header `Retry-After: <1..60>` (integer seconds), JSON body using the common `ApiErrorResponse` shape (`"Too many requests. Please try again later."`).
- **Client IP source:** uses `HttpServletRequest.getRemoteAddr()` by default so clients cannot spoof `X-Forwarded-For`. Only when `app.security.trust-forwarded-for=true` (`APP_SECURITY_TRUST_FORWARDED_FOR=true`) does it read the first hop of `X-Forwarded-For`.
- **Single-instance limitation:** counters live in JVM memory (`ConcurrentHashMap`). Limits reset on restart and are **not** shared across multiple replicas. Use Redis or an API gateway / WAF rate limiter in multi-instance production deployments.

### CORS

Configured in `auth-service` (`SecurityConfig.corsConfigurationSource`):
- **Allowed origins:** **only** `FRONTEND_URL` (trailing slashes stripped; blank or `*` fails startup).
- **Allowed methods:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`.
- **Allowed headers:** `Authorization`, `Content-Type`, `Accept`.
- **Allow credentials:** `false` (no cookies are used).
- **Preflight max age:** `3600` seconds.
- Applied to `/**`.
- Note: `order-service` does **not** configure CORS by default (add an equivalent `CorsConfigurationSource` in your downstream service if called directly from browsers).

---

## 4. Full API Reference

### Base URLs & Conventions

- `auth-service`: `http://localhost:8081` (override via `SERVER_PORT`)
- `order-service`: `http://localhost:8082` (override via `SERVER_PORT`)
- Request/response bodies use `Content-Type: application/json` (except `204 No Content` responses, which have empty bodies).
- All timestamps are ISO-8601 UTC strings (e.g., `"2026-12-23T09:19:22.123456Z"`).
- All IDs in `auth-service` are UUID strings.
- Unknown JSON fields in request bodies (such as `"role": "ADMIN"` sent to `POST /auth/signup`) are ignored by Jackson.
- Emails on `signup`, `login`, `resend-verification`, and `forgot-password` are **trimmed and lowercased** before validation and storage.

### Common Error JSON Shape

Both `auth-service` and `order-service` return the same `ApiErrorResponse` record for errors (`fieldErrors` is omitted when `null` via `@JsonInclude(JsonInclude.Include.NON_NULL)`):

**Standard error (e.g., `401`, `403`, `404`, `409`, `429`, `400` business rule):**

```json
{
  "status": 401,
  "error": "Unauthorized",
  "message": "Invalid email or password.",
  "timestamp": "2026-12-23T09:19:22.123456Z"
}
```

**Validation error (`400 Bad Request` with `fieldErrors` map; multiple messages per field joined with `"; "`):**

```json
{
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed.",
  "timestamp": "2026-12-23T09:19:22.123456Z",
  "fieldErrors": {
    "email": "Email must be valid",
    "password": "Password must be at least 8 characters"
  }
}
```

**Rate-limit error (`429 Too Many Requests` + `Retry-After: 42` header):**

```json
{
  "status": 429,
  "error": "Too Many Requests",
  "message": "Too many requests. Please try again later.",
  "timestamp": "2026-12-23T09:19:22.123456Z"
}
```

**Filter-layer security errors (`JsonSecurityErrorHandlers`):**
- `401 Unauthorized` (+ header `WWW-Authenticate: Bearer`): `"message": "Authentication required."`
- `403 Forbidden`: `"message": "Access denied."`

**Other generic errors handled by `GlobalExceptionHandler`:**

| Status | Cause | `message` |
| --- | --- | --- |
| `400` | Unparseable / missing JSON body | `"Malformed request body."` |
| `400` | Bad path/query parameter type (e.g., invalid UUID or `?enabled=maybe`) | `"Invalid parameter value: <paramName>."` |
| `404` | Unknown path | `"Resource not found."` |
| `405` | Wrong HTTP method | `"Method not allowed."` |
| `415` | Unsupported `Content-Type` | `"Unsupported media type."` |
| `500` | Unhandled server exception | `"An unexpected error occurred."` |

### Endpoint Summary Table

| Service | Method | Path | Auth | Rate-Limited | Success |
| --- | --- | --- | --- | --- | --- |
| `auth-service` | `POST` | `/auth/signup` | Public | Yes (shared 5/min/IP) | `201 Created` |
| `auth-service` | `POST` | `/auth/verify-email` | Public | No | `200 OK` |
| `auth-service` | `POST` | `/auth/resend-verification` | Public | Yes (shared 5/min/IP) | `200 OK` |
| `auth-service` | `POST` | `/auth/login` | Public | Yes (shared 5/min/IP) | `200 OK` |
| `auth-service` | `POST` | `/auth/google` | Public | No | `200 OK` |
| `auth-service` | `POST` | `/auth/refresh` | Public | No | `200 OK` |
| `auth-service` | `POST` | `/auth/logout` | Public | No | `204 No Content` |
| `auth-service` | `POST` | `/auth/forgot-password` | Public | Yes (shared 5/min/IP) | `200 OK` |
| `auth-service` | `POST` | `/auth/reset-password` | Public | No | `200 OK` |
| `auth-service` | `GET` | `/auth/me` | Bearer JWT | No | `200 OK` |
| `auth-service` | `GET` | `/.well-known/jwks.json` | Public | No | `200 OK` |
| `auth-service` | `POST` | `/admin/users/{id}/roles` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `auth-service` | `DELETE` | `/admin/users/{id}/roles/{role}` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `auth-service` | `PATCH` | `/admin/users/{id}/status` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `auth-service` | `GET` | `/admin/users` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `auth-service` | `GET` | `/admin/users/{id}` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `auth-service` | `DELETE` | `/admin/users/{id}` | Bearer JWT (`ADMIN`) | No | `204 No Content` |
| `auth-service` | `GET` | `/actuator/health` | Public | No | `200 OK` |
| `order-service` | `GET` | `/public/ping` | Public | No | `200 OK` |
| `order-service` | `GET` | `/orders` | Bearer JWT | No | `200 OK` |
| `order-service` | `GET` | `/admin/orders` | Bearer JWT (`ADMIN`) | No | `200 OK` |
| `order-service` | `GET` | `/actuator/health` | Public | No | `200 OK` |

---

### Auth Endpoints (`auth-service`)

#### `POST /auth/signup`

Register a new email/password user. Always assigns only the `USER` role (extra fields like `role`/`roles` are ignored). Sends a 24-hour verification link asynchronously after the transaction commits.

- **Auth:** Public
- **Rate limit:** Yes (shared 5 req/min/IP bucket)

**Request body (`SignupRequest`):**

| Field | Type | Required | Validation & Normalization |
| --- | --- | --- | --- |
| `email` | `string` | Yes | Trimmed and lowercased; `@NotBlank`, `@Email`, max `255` chars |
| `password` | `string` | Yes | `@NotBlank`, min `8` chars, max **`72` UTF-8 bytes** (`@MaxUtf8Bytes(72)`, BCrypt limit — multi-byte chars count by byte length) |
| `fullName` | `string` | No | Trimmed (blank becomes `null`); max `150` chars |

```json
{
  "email": "alice@example.com",
  "password": "StrongPassword123!",
  "fullName": "Alice Smith"
}
```

**Success response — `201 Created` (`UserResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": false,
  "roles": ["USER"]
}
```

> Note: `UserResponse` intentionally does **not** include `enabled` or `passwordHash`.

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Validation error (`fieldErrors` present) | `"Validation failed."` (e.g., `"Password must be at least 8 characters"`, `"Password must not exceed 72 bytes in UTF-8"`) |
| `400` | Malformed JSON | `"Malformed request body."` |
| `409` | Email already exists (case-insensitive) | `"An account with this email already exists."` |
| `429` | Shared IP rate limit exceeded (`Retry-After` header) | `"Too many requests. Please try again later."` |

---

#### `POST /auth/verify-email`

Verify a user's email address using the single-use token from `${FRONTEND_URL}/verify-email?token=<token>`.

- **Auth:** Public
- **Rate limit:** No

**Request body (`VerifyEmailRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `token` | `string` | Yes | `@NotBlank` (`"Token is required"`), max `512` chars (`"Invalid or expired token"`) |

```json
{
  "token": "<verification-token-from-email>"
}
```

**Success response — `200 OK` (`MessageResponse`):**

```json
{
  "message": "Email verified successfully."
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Blank or >512 char token (`fieldErrors.token`) | `"Validation failed."` |
| `400` | Missing, wrong type (e.g., reset token), expired (>24h), already used, or superseded by a newer verification email | `"Invalid or expired token."` |

---

#### `POST /auth/resend-verification`

Request a new 24-hour verification email. Always returns the same `200 OK` response regardless of account existence, verification state, or enabled state.

- **Auth:** Public
- **Rate limit:** Yes (shared 5 req/min/IP bucket)

**Request body (`ResendVerificationRequest`):**

| Field | Type | Required | Validation & Normalization |
| --- | --- | --- | --- |
| `email` | `string` | Yes | Trimmed and lowercased; `@NotBlank`, `@Email`, max `255` chars |

```json
{
  "email": "alice@example.com"
}
```

**Success response — `200 OK` (`MessageResponse`):**

```json
{
  "message": "If an unverified account exists for that email, a verification link has been sent."
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Invalid/blank email (`fieldErrors.email`) | `"Validation failed."` |
| `429` | Shared IP rate limit exceeded (`Retry-After` header) | `"Too many requests. Please try again later."` |

---

#### `POST /auth/login`

Authenticate with email and password. Requires a verified and enabled account.

- **Auth:** Public
- **Rate limit:** Yes (shared 5 req/min/IP bucket)

**Request body (`LoginRequest`):**

| Field | Type | Required | Validation & Normalization |
| --- | --- | --- | --- |
| `email` | `string` | Yes | Trimmed and lowercased; `@NotBlank`, `@Email`, max `255` chars |
| `password` | `string` | Yes | `@NotBlank`, max `72` UTF-8 bytes (`@MaxUtf8Bytes(72)`). Note: login does **not** enforce `@Size(min = 8)` |

```json
{
  "email": "alice@example.com",
  "password": "StrongPassword123!"
}
```

**Success response — `200 OK` (`TokenResponse`):**

```json
{
  "accessToken": "<rs256-jwt-access-token>",
  "refreshToken": "<opaque-base64url-refresh-token>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Invalid/blank email or password >72 UTF-8 bytes (`fieldErrors`) | `"Validation failed."` |
| `401` | Unknown email, passwordless (Google-only or wiped) account, or wrong password | `"Invalid email or password."` |
| `403` | Password matched, but account is disabled | `"Account is disabled."` |
| `403` | Password matched and enabled, but email is not verified | `"Email address is not verified."` |
| `429` | Shared IP rate limit exceeded (`Retry-After` header) | `"Too many requests. Please try again later."` |

---

#### `POST /auth/google`

Verify a Google Sign-In ID token, link or create the user account (see [Google Login Flow](#google-login-flow--account-linking-rules)), and issue access + refresh tokens.

- **Auth:** Public
- **Rate limit:** No

**Request body (`GoogleLoginRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `idToken` | `string` | Yes | `@NotBlank` (`"ID token is required"`), max `8192` chars (`"Invalid or expired Google ID token"`) |

```json
{
  "idToken": "<google-oidc-id-token>"
}
```

**Success response — `200 OK` (`TokenResponse`):**

```json
{
  "accessToken": "<rs256-jwt-access-token>",
  "refreshToken": "<opaque-base64url-refresh-token>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Blank or >8192 char `idToken` (`fieldErrors.idToken`) | `"Validation failed."` |
| `401` | `GOOGLE_CLIENT_ID` not configured, bad signature, expired token, wrong `iss`/`aud`, missing `sub`/`email`, or Google JWKS unreachable | `"Invalid or expired Google ID token."` |
| `403` | Google claim `email_verified` is not `true` | `"Email address is not verified."` |
| `403` | Matched user account is disabled | `"Account is disabled."` |
| `409` | Email belongs to an account already linked to a different Google `sub` | `"This account is already linked to a different Google account."` |

---

#### `POST /auth/refresh`

Atomically rotate a refresh token, reload current roles from PostgreSQL, and return a new token pair. If a previously revoked token is reused, **all** refresh tokens for that user are revoked in a `REQUIRES_NEW` transaction and `401` is returned.

- **Auth:** Public (authenticated by the refresh token in the body)
- **Rate limit:** No

**Request body (`RefreshTokenRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `refreshToken` | `string` | Yes | `@NotBlank` (`"Refresh token is required"`). Tokens >512 chars are rejected as `401` in service |

```json
{
  "refreshToken": "<opaque-base64url-refresh-token>"
}
```

**Success response — `200 OK` (`TokenResponse`):**

```json
{
  "accessToken": "<new-rs256-jwt-access-token>",
  "refreshToken": "<new-opaque-base64url-refresh-token>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Blank `refreshToken` (`fieldErrors.refreshToken`) | `"Validation failed."` |
| `401` | Unknown, malformed, >512 chars, expired, deleted user, or **reused revoked token** (reuse revokes all user sessions) | `"Invalid or expired refresh token."` |
| `403` | Valid unrevoked token, but user account is disabled | `"Account is disabled."` |

---

#### `POST /auth/logout`

Idempotently revoke the presented refresh token. Does **not** revoke stateless access tokens (they expire after their 15-minute TTL).

- **Auth:** Public
- **Rate limit:** No

**Request body (`LogoutRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `refreshToken` | `string` | Yes | `@NotBlank` (`"Refresh token is required"`) |

```json
{
  "refreshToken": "<opaque-base64url-refresh-token>"
}
```

**Success response — `204 No Content`**

Empty response body. Returns `204` even if the token does not exist or was already revoked.

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Blank `refreshToken` (`fieldErrors.refreshToken`) | `"Validation failed."` |
| `400` | Malformed JSON | `"Malformed request body."` |

---

#### `POST /auth/forgot-password`

Request a 15-minute password reset email link (`${FRONTEND_URL}/reset-password?token=<token>`). Always returns the exact same `200 OK` message whether or not the account exists or is enabled.

- **Auth:** Public
- **Rate limit:** Yes (shared 5 req/min/IP bucket)

**Request body (`ForgotPasswordRequest`):**

| Field | Type | Required | Validation & Normalization |
| --- | --- | --- | --- |
| `email` | `string` | Yes | Trimmed and lowercased; `@NotBlank`, `@Email`, max `255` chars |

```json
{
  "email": "alice@example.com"
}
```

**Success response — `200 OK` (`MessageResponse`):**

```json
{
  "message": "If an account exists for that email, a password reset link has been sent."
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Invalid/blank email (`fieldErrors.email`) | `"Validation failed."` |
| `429` | Shared IP rate limit exceeded (`Retry-After` header) | `"Too many requests. Please try again later."` |

---

#### `POST /auth/reset-password`

Consume a single-use `RESET_PASSWORD` token, set a new BCrypt(12) password, mark `email_verified = true`, and revoke **all** refresh tokens for that user atomically.

- **Auth:** Public
- **Rate limit:** No

**Request body (`ResetPasswordRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `token` | `string` | Yes | `@NotBlank` (`"Token is required"`), max `512` chars (`"Invalid or expired token"`) |
| `newPassword` | `string` | Yes | `@NotBlank`, min `8` chars, max `72` UTF-8 bytes (`@MaxUtf8Bytes(72)`) |

```json
{
  "token": "<reset-token-from-email>",
  "newPassword": "EvenStrongerPassword456!"
}
```

**Success response — `200 OK` (`MessageResponse`):**

```json
{
  "message": "Password has been reset successfully."
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Missing/invalid `token` or `newPassword` (`fieldErrors`) | `"Validation failed."` |
| `400` | Token missing, wrong type (e.g., verification token), expired (>15 min), already used, superseded, or user disabled/deleted | `"Invalid or expired token."` |

---

#### `GET /auth/me`

Return the authenticated user's profile and current roles from PostgreSQL (also checks that the user still exists and is `enabled`).

- **Auth:** Bearer JWT (`Authorization: Bearer <accessToken>`)
- **Rate limit:** No

**Request body:** None.

**Success response — `200 OK` (`UserResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": true,
  "roles": ["USER"]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `401` | Missing, malformed, tampered, expired, or wrong-issuer JWT (`WWW-Authenticate: Bearer`) | `"Authentication required."` |
| `401` | Non-UUID `sub` or user was deleted after token issuance | `"Invalid or expired authentication token."` |
| `403` | User account is disabled | `"Account is disabled."` |

---

### JWKS & Health Endpoints (`auth-service`)

#### `GET /.well-known/jwks.json`

Publish the active RSA public signing key as a standard JSON Web Key Set (never contains private key parameters).

- **Auth:** Public
- **Rate limit:** No

**Success response — `200 OK`:**

```json
{
  "keys": [
    {
      "kty": "RSA",
      "use": "sig",
      "alg": "RS256",
      "kid": "auth-key-1",
      "n": "<base64url-rsa-modulus>",
      "e": "AQAB"
    }
  ]
}
```

#### `GET /actuator/health`

Liveness/readiness endpoint. The `mail` health indicator is explicitly disabled (`management.health.mail.enabled: false`) so unconfigured or transiently unreachable SMTP does not report `DOWN`.

- **Auth:** Public
- **Rate limit:** No

**Success response — `200 OK`:**

```json
{
  "status": "UP"
}
```

---

### Admin Endpoints (`auth-service`, `ADMIN` Only)

Every endpoint under `/admin/**` requires a valid Bearer access token containing `"ADMIN"` in the `roles` claim. Missing/invalid tokens return `401`; non-admin tokens return `403 "Access denied."`.

All single-user admin responses reuse `UserRolesResponse` (includes `enabled`, never includes `passwordHash`).

#### `POST /admin/users/{id}/roles`

Idempotently grant `USER` or `ADMIN` to a user.

- **Auth:** Bearer JWT (`ADMIN`)
- **Path parameter:** `id` (`UUID`, required)

**Request body (`RoleAssignmentRequest`):**

| Field | Type | Required | Validation & Normalization |
| --- | --- | --- | --- |
| `role` | `string` | Yes | `@NotBlank` (`"Role is required."`). Trimmed and uppercased; must be `USER` or `ADMIN` (no `ROLE_` prefix) |

```json
{
  "role": "ADMIN"
}
```

**Success response — `200 OK` (`UserRolesResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": true,
  "enabled": true,
  "roles": ["ADMIN", "USER"]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Blank `role` (`fieldErrors.role`) | `"Validation failed."` |
| `400` | Unknown role name (including `"ROLE_ADMIN"`) | `"Invalid role name. Accepted values are USER or ADMIN (case-insensitive, without the ROLE_ prefix)."` |
| `400` | Non-UUID `id` | `"Invalid parameter value: id."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |
| `404` | User UUID not found | `"User not found."` |

---

#### `DELETE /admin/users/{id}/roles/{role}`

Idempotently revoke `USER` or `ADMIN` from a user. Admins cannot revoke their own `ADMIN` role.

- **Auth:** Bearer JWT (`ADMIN`)
- **Path parameters:**
  - `id` (`UUID`, required)
  - `role` (`string`, required — `USER` or `ADMIN`, case-insensitive, without `ROLE_` prefix)
- **Request body:** None.

**Success response — `200 OK` (`UserRolesResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": true,
  "enabled": true,
  "roles": ["USER"]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Invalid role name (e.g., `ROLE_ADMIN`, `SUPERADMIN`) | `"Invalid role name. Accepted values are USER or ADMIN (case-insensitive, without the ROLE_ prefix)."` |
| `400` | Non-UUID `id` | `"Invalid parameter value: id."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |
| `404` | User UUID not found | `"User not found."` |
| `409` | Admin attempting to remove their own `ADMIN` role | `"Admins cannot remove their own ADMIN role."` |

---

#### `PATCH /admin/users/{id}/status`

Activate (`enabled: true`) or deactivate (`enabled: false`) a user account. Reversible and idempotent. Deactivation revokes all refresh tokens for the user in the same transaction; reactivation leaves old refresh tokens revoked (user must log in again).

- **Auth:** Bearer JWT (`ADMIN`)
- **Path parameter:** `id` (`UUID`, required)

**Request body (`UserStatusRequest`):**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `enabled` | `boolean` | Yes | `@NotNull` (`"enabled is required."`) |

```json
{
  "enabled": false
}
```

**Success response — `200 OK` (`UserRolesResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": true,
  "enabled": false,
  "roles": ["USER"]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Missing/null `enabled` (`fieldErrors.enabled`) | `"Validation failed."` |
| `400` | Non-UUID `id` or malformed JSON | `"Invalid parameter value: id."` / `"Malformed request body."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |
| `404` | User UUID not found | `"User not found."` |
| `409` | Admin attempting to deactivate their own account | `"Admins cannot deactivate their own account."` |

---

#### `GET /admin/users`

List users paginated and sorted by `createdAt ASC, id ASC`, with optional `enabled` filter. Uses a two-step ID-page-then-fetch query so pagination happens in PostgreSQL while roles are eagerly loaded.

- **Auth:** Bearer JWT (`ADMIN`)
- **Query parameters:**

| Param | Type | Required | Default | Rules |
| --- | --- | --- | --- | --- |
| `enabled` | `boolean` | No | *(all users)* | `true` or `false` |
| `page` | `int` | No | `0` | Must be `>= 0` (0-indexed) |
| `size` | `int` | No | `20` | Must be between `1` and `100` inclusive (not clamped — out of range returns `400`) |

Example: `GET /admin/users?enabled=false&page=0&size=20`

**Success response — `200 OK` (`AdminUserPageResponse`):**

```json
{
  "items": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "alice@example.com",
      "fullName": "Alice Smith",
      "emailVerified": true,
      "enabled": false,
      "roles": ["USER"]
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | `page < 0` | `"Page index must be 0 or greater."` |
| `400` | `size < 1` or `size > 100` | `"Page size must be between 1 and 100."` |
| `400` | Invalid param type (e.g., `?enabled=yes`, `?page=abc`) | `"Invalid parameter value: <name>."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |

---

#### `GET /admin/users/{id}`

Fetch a single user's profile, flags, and roles.

- **Auth:** Bearer JWT (`ADMIN`)
- **Path parameter:** `id` (`UUID`, required)

**Success response — `200 OK` (`UserRolesResponse`):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "fullName": "Alice Smith",
  "emailVerified": true,
  "enabled": true,
  "roles": ["USER"]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Non-UUID `id` | `"Invalid parameter value: id."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |
| `404` | User UUID not found | `"User not found."` |

---

#### `DELETE /admin/users/{id}`

**PERMANENT hard delete with no undo.** Removes the `users` row and cascades via PostgreSQL `ON DELETE CASCADE` to `user_roles`, `oauth_accounts`, `refresh_tokens`, and `email_tokens`. Admins cannot delete their own account, but deleting another admin is allowed. Prefer `PATCH /admin/users/{id}/status` with `{"enabled":false}` when reversibility is desired.

- **Auth:** Bearer JWT (`ADMIN`)
- **Path parameter:** `id` (`UUID`, required)
- **Request body:** None.

**Success response — `204 No Content`**

Empty response body.

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `400` | Non-UUID `id` | `"Invalid parameter value: id."` |
| `401` | Missing/invalid Bearer token | `"Authentication required."` |
| `403` | Caller lacks `ADMIN` role | `"Access denied."` |
| `404` | User UUID not found | `"User not found."` |
| `409` | Admin attempting to delete their own account | `"Admins cannot delete their own account."` |

---

### Sample Resource Server Endpoints (`order-service`)

`order-service` (`http://localhost:8082`) has no database and verifies Bearer JWTs solely against `AUTH_JWK_SET_URI` and `AUTH_ISSUER`.

#### `GET /public/ping`

Public liveness check.

- **Auth:** Public

**Success response — `200 OK` (`PingResponse`):**

```json
{
  "status": "ok",
  "service": "order-service"
}
```

---

#### `GET /orders`

Returns the caller's identity extracted from the JWT claims alongside 2 sample orders. Accepts any valid JWT (even one with an empty or missing `roles` claim).

- **Auth:** Bearer JWT (any valid token)

**Success response — `200 OK` (`OrdersResponse`):**

```json
{
  "caller": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "alice@example.com",
    "roles": ["USER"]
  },
  "orders": [
    {
      "id": "ord-1001",
      "item": "Mechanical Keyboard",
      "status": "SHIPPED",
      "amount": 129.00
    },
    {
      "id": "ord-1002",
      "item": "USB-C Dock",
      "status": "PROCESSING",
      "amount": 79.50
    }
  ]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `401` | Missing, expired, tampered, wrong-issuer, or wrong-signing-key JWT (`WWW-Authenticate: Bearer`) | `"Authentication required."` |

---

#### `GET /admin/orders`

Protected by both `.requestMatchers("/admin/**").hasRole("ADMIN")` and `@PreAuthorize("hasRole('ADMIN')")`. Returns the caller's identity and 3 sample orders.

- **Auth:** Bearer JWT (`ADMIN`)

**Success response — `200 OK` (`OrdersResponse`):**

```json
{
  "caller": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "admin@example.com",
    "roles": ["ADMIN", "USER"]
  },
  "orders": [
    {
      "id": "ord-1001",
      "item": "Mechanical Keyboard",
      "status": "SHIPPED",
      "amount": 129.00
    },
    {
      "id": "ord-1002",
      "item": "USB-C Dock",
      "status": "PROCESSING",
      "amount": 79.50
    },
    {
      "id": "ord-1003",
      "item": "27-inch Monitor",
      "status": "DELIVERED",
      "amount": 349.99
    }
  ]
}
```

**Error cases:**

| Status | Condition | Example `message` |
| --- | --- | --- |
| `401` | Missing, expired, tampered, wrong-issuer, or wrong-signing-key JWT (`WWW-Authenticate: Bearer`) | `"Authentication required."` |
| `403` | Valid JWT lacking `"ADMIN"` in `roles` claim | `"Access denied."` |

---

#### `GET /actuator/health`

- **Auth:** Public
- **Success response — `200 OK`:** `{"status": "UP"}`

---

#### Removing `order-service` (sample only — safe to delete)

> **`order-service` is NOT part of the auth microservice and is NOT a real
> business service.** It is a small sample/demo included only to show how a
> downstream service verifies JWTs via JWKS without touching the auth
> database. Its orders are hardcoded. **Remove it before using this project
> for real work, or replace it with your own service** (see
> [6. Other-Service Integration Guide](#6-other-service-integration-guide)).

To remove it, delete the `order-service/` folder:

```bash
rm -rf order-service
```

That is all. Nothing in `auth-service`, `docker-compose.yml`, or the
database references `order-service`, so removing it needs no code change,
no migration, and does not affect authentication in any way. You can also
drop `AUTH_JWK_SET_URI` and `AUTH_ISSUER` from your `.env` — only the
sample (and your future downstream services) use them. Keep the folder only
while learning/testing the integration pattern; do not deploy it to
production as a business service.

---

### End-to-End `curl` Walkthrough

> Remember the shared rate limit: **5 requests/min/IP** across `signup`, `login`, `forgot-password`, and `resend-verification`. Wait 60 seconds if you hit `429` while running these sequentially.

```bash
# 1. Signup
curl -sS -X POST http://localhost:8081/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"StrongPassword123!","fullName":"Alice Smith"}'

# 2. Verify email (grab the token from Mailpit at http://localhost:8025 or your inbox)
curl -sS -X POST http://localhost:8081/auth/verify-email \
  -H 'Content-Type: application/json' \
  -d '{"token":"<verification-token>"}'

# 3. Login (returns accessToken + refreshToken)
curl -sS -X POST http://localhost:8081/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"StrongPassword123!"}'

# 4. Call /auth/me and sample order-service
curl -sS http://localhost:8081/auth/me \
  -H "Authorization: Bearer <accessToken>"

curl -sS http://localhost:8082/orders \
  -H "Authorization: Bearer <accessToken>"

# 5. Refresh (IMPORTANT: save the NEW refreshToken and discard the old one!)
curl -sS -X POST http://localhost:8081/auth/refresh \
  -H 'Content-Type: application/json' \
  -d '{"refreshToken":"<refreshToken>"}'

# 6. Logout (returns 204 No Content)
curl -i -X POST http://localhost:8081/auth/logout \
  -H 'Content-Type: application/json' \
  -d '{"refreshToken":"<newest-refreshToken>"}'

# 7. Admin calls (requires ADMIN access token)
curl -sS "http://localhost:8081/admin/users?enabled=true&page=0&size=20" \
  -H "Authorization: Bearer <admin-accessToken>"

curl -sS -X POST http://localhost:8081/admin/users/<user-uuid>/roles \
  -H "Authorization: Bearer <admin-accessToken>" \
  -H 'Content-Type: application/json' \
  -d '{"role":"ADMIN"}'

curl -sS -X PATCH http://localhost:8081/admin/users/<user-uuid>/status \
  -H "Authorization: Bearer <admin-accessToken>" \
  -H 'Content-Type: application/json' \
  -d '{"enabled":false}'

curl -sS http://localhost:8082/admin/orders \
  -H "Authorization: Bearer <admin-accessToken>"
```

---

## 5. Frontend Integration Guide

### Base URL & Environment Configuration

Expose service base URLs via your frontend build/runtime environment (no secrets belong in the frontend):

```env
AUTH_API_BASE_URL=http://localhost:8081
ORDER_API_BASE_URL=http://localhost:8082
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
```

Make sure the frontend origin (scheme + host + port, no trailing slash) matches `FRONTEND_URL` in `auth-service`.

### Token Storage Trade-Offs

Because `auth-service` sets **no cookies** (`allowCredentials: false`) and returns both tokens in JSON, the frontend must choose where to hold them:

| Token | Recommended Storage | Trade-Off |
| --- | --- | --- |
| `accessToken` (15-min JWT) | **In memory** (JS module variable / auth store) | Best XSS hygiene (not readable from `localStorage` on next page load); re-obtained silently on reload if a refresh token survives |
| `refreshToken` (7-day opaque) | **Option A: In memory** (most secure, lost on tab reload) | User must log in again after refreshing the browser tab |
| `refreshToken` | **Option B: `sessionStorage`** (per-tab) | Survives soft reload in same tab, cleared when tab closes; still readable by XSS |
| `refreshToken` | **Option C: `localStorage`** (persisted across tabs/restarts) | Best UX, **highest XSS risk**; also requires cross-tab refresh locking (see below!) |
| `refreshToken` | **Option D: Thin BFF proxy with `HttpOnly; Secure; SameSite=Lax` cookie** | Strongest browser protection if you run a server-side frontend/BFF (e.g., Next.js route handlers) that calls `auth-service` server-to-server |

Never put `accessToken` or `refreshToken` in URL query parameters or browser logs.

### Attaching `Authorization: Bearer` & Refresh Flow

1. Attach `Authorization: Bearer <accessToken>` on every protected call (`GET /auth/me`, `/admin/**`, `order-service` `/orders`, `/admin/orders`, and your own microservices).
2. Do **not** attach `Authorization` to public auth endpoints (`login`, `signup`, `google`, `refresh`, `logout`, `verify-email`, `resend-verification`, `forgot-password`, `reset-password`).
3. When a protected API call returns **`401 Unauthorized`**:
   - **Single-flight refresh once:** if multiple requests fail with `401` simultaneously, share **one** in-flight `POST /auth/refresh` promise so you do **not** send the same old `refreshToken` twice.
   - Immediately replace the stored `refreshToken` and `accessToken` with the response values **before** retrying.
   - Retry the original request **once** with the new `accessToken`.
   - If refresh fails (`401` or `403`), clear both tokens from storage and redirect to `/login`.
4. **Never retry a failed refresh with an old refresh token** — reuse triggers `REQUIRES_NEW` revocation of **all** sessions for that user across all devices. If using `localStorage` across multiple browser tabs, coordinate refresh calls with `navigator.locks` (or `BroadcastChannel` / `storage` event) so two tabs do not race with the same token.
5. On user-initiated logout, call `POST /auth/logout` with `{ "refreshToken": currentRefreshToken }`, then clear both tokens locally even if the network call fails.

### Required Frontend Routes & Pages

Email links are constructed in `AuthService.java` using `FRONTEND_URL` + exact paths `/verify-email` and `/reset-password` with a URL-encoded `token` query parameter:

| Route | Query Params | Backend Endpoint Called | Frontend Behavior |
| --- | --- | --- | --- |
| `/signup` | — | `POST /auth/signup` | Show inline `fieldErrors` (email, password 8 chars / 72 UTF-8 bytes, fullName). On `201`, show "Check your email to verify your account" message and link to resend verification |
| `/verify-email` | `?token=<token>` | `POST /auth/verify-email` | Extract `token` from URL query string and POST `{ "token": token }`. Guard against React StrictMode double-calling `useEffect` (token is **single-use** — a second call fails with `400`!). On `200`, show success + link to `/login`; on `400`, show link to resend verification |
| `/login` | — | `POST /auth/login` (+ `POST /auth/google` button) | Store `accessToken` + `refreshToken`, then fetch `GET /auth/me`. On `403 "Email address is not verified."`, offer a "Resend verification email" action (`POST /auth/resend-verification`). On `403 "Account is disabled."`, show disabled notice |
| `/forgot-password` | — | `POST /auth/forgot-password` | Show the returned uniform message regardless of account existence; handle `429` using `Retry-After` |
| `/reset-password` | `?token=<token>` | `POST /auth/reset-password` | Extract `token` from URL query string, collect `newPassword` (8 chars / 72 UTF-8 bytes), POST `{ "token", "newPassword" }`. On `200`, clear any local tokens and send user to `/login` (all refresh tokens were revoked) |
| `/resend-verification` *(or inline on login/verify)* | — | `POST /auth/resend-verification` | Display uniform `200` message; handle `429` using `Retry-After` |
| `/account` *(authenticated)* | — | `GET /auth/me`, `POST /auth/logout` | Display profile (`email`, `fullName`, `emailVerified`, `roles`) and logout button |
| `/admin/users` *(ADMIN)* | — | See mapping table below | Admin user management UI |

### Google Sign-In Integration

- Load Google Identity Services (`https://accounts.google.com/gsi/client`) with your `GOOGLE_CLIENT_ID` (must match backend `GOOGLE_CLIENT_ID` **exactly**).
- Never include a Google client secret in frontend code.
- In the Google callback, take `response.credential` (the ID token JWT) and POST it to `POST /auth/google` as `{ "idToken": response.credential }`.
- Handle `TokenResponse` identically to password login (store `accessToken` + `refreshToken`, fetch `GET /auth/me`).
- Handle error responses cleanly: `403` (unverified Google email or disabled account), `409` (email linked to a different Google account), `401` (invalid/expired token or audience mismatch).

### Role-Based UI Gating & Admin Screens Mapping

Fetch `GET /auth/me` after login (and on app boot after refresh) to read `roles` (e.g., `["USER"]` or `["ADMIN", "USER"]`). Show/hide navigation items and admin pages based on `roles.includes("ADMIN")`.

> **UI gating is UX only, not security.** Any user can edit JavaScript in DevTools. Security is enforced solely by backend JWT signature validation, `iss`/`exp` checks, and `@PreAuthorize("hasRole('ADMIN')")` / `.hasRole("ADMIN")`.

| Admin Screen / Action | Endpoint | Notes |
| --- | --- | --- |
| Users table with Active/Inactive/All filter & pagination | `GET /admin/users?enabled=&page=0&size=20` | `page` is 0-indexed; `size` max is `100`; use `totalElements` and `totalPages` |
| User detail drawer / page | `GET /admin/users/{id}` | Shows `emailVerified`, `enabled`, `roles` |
| Grant role button | `POST /admin/users/{id}/roles` | Body `{ "role": "ADMIN" }` or `{ "role": "USER" }` (no `ROLE_` prefix) |
| Revoke role button | `DELETE /admin/users/{id}/roles/{role}` | Hide/disable revoking `ADMIN` on the currently logged-in admin (`409` on backend) |
| Activate / Deactivate toggle | `PATCH /admin/users/{id}/status` | Reversible (`{ "enabled": false \| true }`). Hide/disable on current admin (`409` on backend) |
| Permanently Delete button | `DELETE /admin/users/{id}` | **Show an explicit destructive confirmation dialog** (no undo!). Hide/disable on current admin (`409` on backend) |

Note: after an admin modifies **another** user's roles, that user's existing access token keeps old roles until refresh (max 15 min). After deactivating or deleting a user, `auth-service`'s `GET /auth/me` blocks immediately, while downstream services like `order-service` block once the 15-min token expires.

### Framework-Neutral Fetch + Single-Flight Refresh Example

```javascript
// Minimal framework-neutral API client pseudocode.
// Replace token storage with your chosen strategy (memory / sessionStorage / BFF).

const AUTH_BASE = import.meta.env?.AUTH_API_BASE_URL ?? "http://localhost:8081";

let accessToken = null;
let refreshToken = null;
let refreshPromise = null; // single-flight lock to prevent parallel refresh reuse!

export function setTokens(tokens) {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken; // ALWAYS overwrite with the newest refreshToken
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
}

export async function login(email, password) {
  const res = await fetch(`${AUTH_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await res.json(); // ApiErrorResponse shape
  const tokens = await res.json();
  setTokens(tokens);
  return tokens;
}

async function refreshOnce() {
  if (!refreshToken) throw new Error("No refresh token");
  if (!refreshPromise) {
    const tokenToUse = refreshToken;
    refreshPromise = (async () => {
      const res = await fetch(`${AUTH_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: tokenToUse }),
      });
      if (!res.ok) {
        clearTokens();
        throw await res.json();
      }
      const tokens = await res.json();
      setTokens(tokens); // store newest refreshToken BEFORE any retry
      return tokens;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiFetch(url, options = {}, retried = false) {
  const headers = new Headers(options.headers ?? {});
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 && !retried && refreshToken) {
    try {
      await refreshOnce();
    } catch {
      clearTokens();
      window.location.assign("/login");
      throw new Error("Session expired");
    }
    return apiFetch(url, options, true); // retry original request ONCE
  }

  return res;
}

export async function logout() {
  const tokenToRevoke = refreshToken;
  clearTokens();
  if (tokenToRevoke) {
    await fetch(`${AUTH_BASE}/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: tokenToRevoke }),
    }).catch(() => {});
  }
}
```

---

## 6. Other-Service Integration Guide

Any other microservice (Java/Spring Boot, Go, Node.js, Python, etc.) verifies `auth-service` JWTs independently using standard OAuth2/JWKS tooling.

### How Resource Servers Verify Tokens

1. Download and cache the public RSA key(s) from `AUTH_JWK_SET_URI` (e.g., `http://localhost:8081/.well-known/jwks.json`), matching the token header's `kid`.
2. Verify the **RS256** signature.
3. Verify `exp` (and `nbf` if present) and require `iss` to equal `AUTH_ISSUER` (`JWT_ISSUER`).
4. Read the `roles` array claim (e.g., `["ADMIN", "USER"]`) and prefix each entry with `ROLE_` so Spring Security's `hasRole("ADMIN")` / `@PreAuthorize("hasRole('ADMIN')")` work out of the box.
5. Read the user ID from `sub` (`jwt.getSubject()`) and email from `email` (`jwt.getClaimAsString("email")`).

### Environment Variables for Downstream Services

| Variable | Example | Rule |
| --- | --- | --- |
| `AUTH_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | Absolute `http`/`https` URL reachable from the service (e.g., internal service DNS inside Docker/Kubernetes) |
| `AUTH_ISSUER` | `http://localhost:8081` | **Must match `auth-service`'s `JWT_ISSUER` character-for-character** (including scheme, host, port, and no extra trailing slash) |

### Minimal `application.yml`

Adapted directly from `order-service/src/main/resources/application.yml`:

```yaml
server:
  port: ${SERVER_PORT:8082}

spring:
  application:
    name: my-resource-service

management:
  endpoints:
    web:
      exposure:
        include: health

app:
  auth:
    jwk-set-uri: ${AUTH_JWK_SET_URI:}
    issuer: ${AUTH_ISSUER:}
```

### Minimal Security & JWT Config (from `order-service`)

Required dependencies (Spring Boot `4.2.1`): `spring-boot-starter-webmvc`, `spring-boot-starter-security`, `spring-boot-starter-security-oauth2-resource-server`.

**`AuthProperties.java`:**

```java
@ConfigurationProperties(prefix = "app.auth")
public record AuthProperties(String jwkSetUri, String issuer) {}
```

**`JwtConfig.java`:**

```java
@Configuration
public class JwtConfig {

    private final String jwkSetUri;
    private final String issuer;

    public JwtConfig(AuthProperties authProperties) {
        this.jwkSetUri = authProperties.jwkSetUri().trim(); // add blank/URL validation as in order-service
        this.issuer = authProperties.issuer().trim();       // add blank validation as in order-service
    }

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();
        // Validates issuer, exp, and nbf; JWKS keys are fetched lazily and cached by Nimbus.
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(issuer));
        return decoder;
    }
}
```

**`JwtRoleAuthenticationConverter.java`:**

```java
public final class JwtRoleAuthenticationConverter {

    public static final String ROLES_CLAIM = "roles";
    private static final String ROLE_PREFIX = "ROLE_";

    private JwtRoleAuthenticationConverter() {}

    static JwtAuthenticationConverter create() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Object rawRoles = jwt.getClaim(ROLES_CLAIM);
            if (!(rawRoles instanceof Collection<?> roleValues)) {
                return List.of();
            }
            List<GrantedAuthority> authorities = new ArrayList<>(roleValues.size());
            for (Object value : roleValues) {
                if (value instanceof String role && !role.isBlank()) {
                    authorities.add(new SimpleGrantedAuthority(ROLE_PREFIX + role.trim()));
                }
            }
            return authorities;
        });
        return converter;
    }
}
```

**`SecurityConfig.java`:**

```java
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableConfigurationProperties(AuthProperties.class)
public class SecurityConfig {

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        return JwtRoleAuthenticationConverter.create();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtDecoder jwtDecoder,
            JwtAuthenticationConverter jwtAuthenticationConverter,
            ObjectMapper objectMapper // tools.jackson.databind.ObjectMapper (Jackson 3 in Boot 4)
    ) throws Exception {
        JsonSecurityErrorHandlers errorHandlers = new JsonSecurityErrorHandlers(objectMapper);

        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/public/ping").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt
                                .decoder(jwtDecoder)
                                .jwtAuthenticationConverter(jwtAuthenticationConverter)
                        )
                        .authenticationEntryPoint(errorHandlers.authenticationEntryPoint())
                        .accessDeniedHandler(errorHandlers.accessDeniedHandler())
                )
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(errorHandlers.authenticationEntryPoint())
                        .accessDeniedHandler(errorHandlers.accessDeniedHandler())
                )
                .build();
    }
}
```

And protect individual controller methods with `@PreAuthorize("hasRole('ADMIN')")` (as in `OrderController.listAllOrders`). See `order-service/src/main/java/com/odoo/order/security/JsonSecurityErrorHandlers.java` for the exact 401/403 JSON writer returning `ApiErrorResponse` with `WWW-Authenticate: Bearer`.

### Integration Rules & Revocation Window

- **NEVER** connect another service to `auth-service`'s PostgreSQL database.
- **NEVER** call `auth-service` (e.g., `/auth/me`) on every incoming request — that destroys stateless scalability and creates a single point of failure.
- **Revocation window = access token TTL (15 minutes):** when an admin deactivates or deletes a user, or revokes/grants a role, or when a user logs out or resets their password, already-issued access tokens stay valid on downstream resource servers until their `exp` claim passes (at most 15 minutes). By contrast, `auth-service`'s own `GET /auth/me` queries PostgreSQL and rejects disabled/deleted users immediately.
- **Do not duplicate `JWT_PRIVATE_KEY_PATH`** in downstream services — they only need the public JWKS URL.
- **Key rotation note:** `auth-service` currently loads a single RSA keypair (`JWT_KID`). When rotating keys in production, publish both the old and new public keys in JWKS for at least 15 minutes before removing the old key.
- **CORS:** if browsers call your downstream service directly, add a `CorsConfigurationSource` allowing your `FRONTEND_URL`.

---

## 7. Database Schema Summary

Managed exclusively by Flyway in `auth-service/src/main/resources/db/migration/V1__init.sql` (6 tables total; Hibernate runs with `ddl-auto: validate`).

| Table | Purpose | Key Columns & Constraints |
| --- | --- | --- |
| `users` | Core user accounts (password and/or Google-linked) | `id` (`UUID` PK, `gen_random_uuid()`), `email` (`VARCHAR(255)` UNIQUE, `CHECK (email = lower(email))`), `password_hash` (`VARCHAR(100)`, nullable for Google/wiped accounts), `full_name` (`VARCHAR(150)`, nullable), `email_verified` (`BOOLEAN`, default `false`), `enabled` (`BOOLEAN`, default `true`), `created_at`/`updated_at` (`TIMESTAMPTZ`) |
| `roles` | Seeded role catalog | `id` (`SMALLSERIAL` PK), `name` (`VARCHAR(50)` UNIQUE). **Seeded rows:** `'USER'`, `'ADMIN'` |
| `user_roles` | Many-to-many join between users and roles | Composite PK `(user_id, role_id)`; FKs to `users(id)` and `roles(id)` both `ON DELETE CASCADE` |
| `oauth_accounts` | External OAuth provider links (Google only) | `id` (`UUID` PK), `user_id` (`UUID` FK → `users` `ON DELETE CASCADE`), `provider` (`VARCHAR(30)`, `'google'`), `provider_user_id` (`VARCHAR(255)`, Google `sub`), `created_at`. `UNIQUE (provider, provider_user_id)` and `UNIQUE (user_id, provider)` |
| `refresh_tokens` | Active & revoked 7-day refresh tokens (hashed) | `id` (`UUID` PK), `user_id` (`UUID` FK → `users` `ON DELETE CASCADE`), `token_hash` (`VARCHAR(64)` UNIQUE, SHA-256 hex), `expires_at` (`TIMESTAMPTZ`), `revoked` (`BOOLEAN`, default `false`), `created_at`. Index: `idx_refresh_tokens_user(user_id)` |
| `email_tokens` | Single-use verification (24h) & reset (15m) tokens (hashed) | `id` (`UUID` PK), `user_id` (`UUID` FK → `users` `ON DELETE CASCADE`), `token_hash` (`VARCHAR(64)` UNIQUE, SHA-256 hex), `type` (`VARCHAR(20)` `CHECK (type IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))`), `expires_at`, `used_at` (nullable), `created_at`. Index: `idx_email_tokens_user(user_id)` |

---

## 8. Security Notes

- **BCrypt strength 12:** used for all password hashes (`BCryptPasswordEncoder(12)`). During login for unknown or passwordless accounts, a precomputed dummy hash is verified to reduce email-enumeration timing signals.
- **Password byte limit:** passwords must be `>= 8` characters and `<= 72` **UTF-8 bytes** (matching BCrypt's 72-byte input cap; multi-byte characters like `€` or emoji consume 3–4 bytes each).
- **SHA-256 token hashing:** both refresh tokens and email tokens are 32 random bytes from `SecureRandom` encoded as Base64URL (no padding); only their 64-character lowercase SHA-256 hex digests are stored in PostgreSQL.
- **Stateless auth, no cookies:** CSRF is disabled, `SessionCreationPolicy.STATELESS`, HTTP Basic/form login/logout/request cache disabled.
- **Secrets & keys from environment:** never commit `.env`, `keys/private.pem`, or real credentials. `RsaKeyLoader` fails fast on missing/malformed/mismatched keys.
- **No secret logging:** passwords, password hashes, raw refresh tokens, raw email tokens, full email links, and Google ID tokens are never logged or returned after issuance. `BrevoSmtpEmailSender` also redacts tokens and `token=...` query params from SMTP exception messages.
- **HTTPS in production:** always terminate TLS in front of `auth-service`, `order-service`, and the frontend; set `JWT_ISSUER`, `AUTH_ISSUER`, `AUTH_JWK_SET_URI`, and `FRONTEND_URL` to `https://` URLs.
- **Trusted proxy flag:** `app.security.trust-forwarded-for` defaults to `false`. Enabling it without a trusted reverse proxy that overwrites `X-Forwarded-For` allows clients to spoof IPs and bypass rate limits.
- **Rate-limit scaling:** `RateLimitFilter` uses an in-memory `ConcurrentHashMap` (5/min/IP shared bucket). In multi-instance deployments, add distributed/edge rate limiting.
- **Hard delete warning:** `DELETE /admin/users/{id}` permanently deletes the user and cascades across all 4 child tables with no undo. Prefer `PATCH /admin/users/{id}/status` with `{"enabled":false}` for reversible suspension.
- **Self-lockout guards:** admins cannot remove their own `ADMIN` role, deactivate their own account, or delete their own account (`409 Conflict`). Deleting *another* admin is permitted.
- **First `ADMIN` creation:** only via SQL against `user_roles` (see [Create the First `ADMIN` User](#create-the-first-admin-user-sql)); no backdoor endpoint exists.
- **Google pre-account-takeover defense:** linking Google to an unverified email/password account wipes `password_hash` and revokes all refresh tokens before issuing new tokens.
- **Atomic refresh rotation:** `PESSIMISTIC_WRITE` row lock prevents concurrent double-redemption; reuse detection commits `revokeAllByUserId` in a `REQUIRES_NEW` transaction despite returning `401`.

---

## 9. Testing

Both services use JUnit 5 and Spring Boot MockMvc (`spring-boot-starter-webmvc-test`).

- **`auth-service` tests require Docker running** (Testcontainers automatically starts a `postgres:18-alpine` container and runs Flyway `V1__init.sql`). No `.env`, real RSA keys, Google credentials, or SMTP server are needed — `AbstractIntegrationTest` generates an ephemeral RSA-2048 keypair and registers `CapturingEmailSender` and `StubGoogleIdTokenVerifier` as `@Primary` test beans.
- **`order-service` tests do not need Docker** — `OrderServiceSecurityTest` launches an in-process `com.sun.net.httpserver.HttpServer` serving a test JWKS.

```bash
# auth-service (34 tests across 7 classes; requires Docker)
(cd auth-service && ./mvnw test)

# order-service (10 tests across 1 class; no Docker needed)
(cd order-service && ./mvnw test)
```

**Current verified test counts (44 tests total, 0 failures/errors/skipped):**

| Service | Test Class | Tests | What It Covers |
| --- | --- | --- | --- |
| `auth-service` | `AuthFlowIntegrationTest` | 7 | Signup, lowercase email, duplicate `409`, weak & >72-byte passwords, ignoring extra `role`/`roles`, login gates, RS256 claims/`kid`, JWKS, `/auth/me` |
| `auth-service` | `RefreshAndLogoutIntegrationTest` | 5 | Rotation, concurrent double-refresh atomicity, reuse revoking all sessions (`REQUIRES_NEW`), role reload & disabled reject on refresh, idempotent `204` logout |
| `auth-service` | `EmailVerificationAndResetIntegrationTest` | 6 | Verify email single-use/expiry/wrong-type, resend uniform `200` & invalidation, forgot/reset password revoking refresh tokens & marking verified, email failure safety |
| `auth-service` | `GoogleLoginIntegrationTest` | 7 | New Google user, lookup by `(google, sub)` after email change, linking verified (keeps password), linking unverified (wipes password & revokes tokens), unverified claim `403`, disabled `403`, different `sub` `409` |
| `auth-service` | `AdminRoleIntegrationTest` | 3 | Grant/revoke idempotency, case-insensitive input & rejecting `ROLE_` prefix, self-demotion `409`, RBAC `401`/`403` |
| `auth-service` | `AdminUserIntegrationTest` | 5 | List pagination & `enabled` filter, `GET /admin/users/{id}`, deactivate/reactivate & token revocation, hard delete cascade & re-signup new UUID, self-deactivate/self-delete `409`, deleting another admin allowed |
| `auth-service` | `RateLimitIntegrationTest` | 1 | Shared 5/min/IP sliding-window bucket across signup/login/forgot-password/resend-verification, `429` + `Retry-After` |
| `order-service` | `OrderServiceSecurityTest` | 10 | `/public/ping`, `/orders` & `/admin/orders` auth/RBAC, expired/wrong-issuer/wrong-key `401`, missing `roles` claim |
| **Total** | **8 test classes** | **44** | — |

---

## 10. Troubleshooting

| Symptom / Error | Likely Cause | Fix |
| --- | --- | --- |
| `403` `"Email address is not verified."` on `/auth/login` | User signed up with email/password and hasn't clicked the verification link | Open Mailpit (`http://localhost:8025`) or inbox, submit token to `POST /auth/verify-email`, or call `POST /auth/resend-verification` |
| `403` `"Account is disabled."` on login / Google / refresh / `/auth/me` | Admin deactivated the user (`enabled = false`) | Reactivate via `PATCH /admin/users/{id}/status` with `{"enabled":true}` (user must sign in again afterward) |
| `409` on `POST /auth/signup` | Email already exists (case-insensitive) | Direct user to `/login` or `/forgot-password` |
| `409` on `POST /auth/google` | Email is already linked to a different Google account (`sub`) | Sign in with the originally linked Google account or email/password |
| `409` on admin role revoke / status / delete | Admin tried to demote, deactivate, or delete themselves | Perform the action from a different `ADMIN` account (self-protection is intentional) |
| `429` `"Too many requests. Please try again later."` | Shared 5/min/IP bucket exhausted across `signup`, `login`, `forgot-password`, `resend-verification` | Wait `Retry-After` seconds; in tests, vary `remoteAddr` (default uses `getRemoteAddr()`, ignoring spoofed `X-Forwarded-For`) |
| `401` on `POST /auth/refresh` and all sessions suddenly logged out | An old/revoked refresh token was sent again (reuse detection) | Ensure the client always saves the newest `refreshToken` and uses a single-flight lock to avoid concurrent duplicate refreshes |
| `401` on `order-service` with a valid `auth-service` token | `AUTH_ISSUER` mismatch with `JWT_ISSUER` (e.g., trailing slash or `http` vs `https`), or expired token (>15 min), or mismatched key | Compare `iss` claim in JWT with `AUTH_ISSUER` character-for-character; verify `AUTH_JWK_SET_URI` returns the same `kid` |
| `auth-service` fails to start: `JWT_PRIVATE_KEY_PATH file does not exist` or modulus mismatch | Relative `./keys/...` resolved from `auth-service/` instead of repo root, wrong key format (not PKCS#8 / X.509), or mismatched pair | Export absolute paths (`$(pwd)/keys/private.pem` & `public.pem`) and regenerate with the OpenSSL commands in [Section 2](#generate-rsa-keypair-openssl) |
| Emails never arrive with Brevo | Wrong SMTP key (used account password/API key), unverified `MAIL_FROM` sender, or blocked port `587` | Verify sender in Brevo, regenerate SMTP key for `BREVO_SMTP_PASSWORD`, check `BREVO_SMTP_USERNAME` = SMTP login email, inspect sanitized error logs |
| Emails fail with Mailpit | `BREVO_SMTP_USERNAME` is non-empty (SMTP auth stays on) or Mailpit isn't running | Start `docker compose --profile dev up -d`, leave `BREVO_SMTP_USERNAME=` and `BREVO_SMTP_PASSWORD=` blank, set `BREVO_SMTP_HOST=localhost` and `BREVO_SMTP_PORT=1025` |
| `401` `"Invalid or expired Google ID token."` | `GOOGLE_CLIENT_ID` blank or does not match frontend Client ID (`aud`), expired ID token, or outbound HTTPS to Google JWKS blocked | Match `GOOGLE_CLIENT_ID` on frontend & backend, verify Web Client ID Authorized JavaScript origin matches `FRONTEND_URL`, check logs for JWKS retrieval warnings |
| Browser CORS preflight blocked | `FRONTEND_URL` does not match browser origin exactly (scheme, host, port) | Set `FRONTEND_URL` to exact frontend origin (e.g., `http://localhost:3000`); restart `auth-service` |
| `order-service` binds to port `8081` / port already in use | `SERVER_PORT=8081` uncommented in shared `.env` | Comment out `SERVER_PORT` in `.env` or run `SERVER_PORT=8082 ./mvnw spring-boot:run` |
| `400` `"Password must not exceed 72 bytes in UTF-8"` | Password has <=72 chars but >72 UTF-8 bytes (multi-byte chars/emoji) | Shorten password so UTF-8 byte length is `<= 72` |
| `400` on `/admin/users/{id}/roles` with `ROLE_ADMIN` | Passed `ROLE_` prefix | Pass `"ADMIN"` or `"USER"` without the `ROLE_` prefix |
| `400` `"Page size must be between 1 and 100."` | Requested `size > 100` or `size < 1` on `GET /admin/users` | Pass `size` in `1..100` (default `20`) |
| `auth-service` tests fail to start container | Docker daemon is stopped or unreachable | Start Docker and re-run `(cd auth-service && ./mvnw test)` |

---

## 11. For AI Agents Working in This Repo

### Where Code Lives per Feature

| Feature | Controller | Service | DTOs | Entities / Repositories | Integration Tests |
| --- | --- | --- | --- | --- | --- |
| Signup, login, `/auth/me`, email/reset, Google, refresh, logout | `auth/controller/AuthController.java` | `auth/service/AuthService.java` | `auth/dto/*.java` | `user/entity/User.java`, `user/repository/UserRepository.java`, `user/entity/OAuthAccount.java`, `user/repository/OAuthAccountRepository.java` | `AuthFlowIntegrationTest`, `EmailVerificationAndResetIntegrationTest`, `GoogleLoginIntegrationTest`, `RefreshAndLogoutIntegrationTest` |
| Refresh & email tokens | *(via `AuthController`)* | `token/service/RefreshTokenService.java`, `RefreshTokenRevocationService.java`, `EmailTokenService.java` | `auth/dto/*Request.java` | `token/entity/RefreshToken.java`, `EmailToken.java`, `EmailTokenType.java`, `token/repository/*.java` | `RefreshAndLogoutIntegrationTest`, `EmailVerificationAndResetIntegrationTest` |
| Email delivery | *(via `AuthService`)* | `email/service/EmailSender.java`, `BrevoSmtpEmailSender.java` | — | — | `CapturingEmailSender` (stub) |
| RSA keys, JWT signing, JWKS | `security/JwksController.java` | `security/JwtTokenService.java`, `RsaKeyLoader.java` | — | — | `AuthFlowIntegrationTest` |
| Google ID token verification | *(via `AuthController`)* | `security/GoogleIdTokenVerifier.java`, `GoogleJwtIdTokenVerifier.java` | `auth/dto/GoogleLoginRequest.java` | `user/entity/OAuthAccount.java` | `GoogleLoginIntegrationTest` (`StubGoogleIdTokenVerifier`) |
| Security filter chain, CORS, rate limit | — | `security/SecurityConfig.java`, `JwtConfig.java`, `JwtRoleAuthenticationConverter.java`, `RateLimitFilter.java`, `JsonSecurityErrorHandlers.java` | `exception/ApiErrorResponse.java` | — | `RateLimitIntegrationTest`, `AuthFlowIntegrationTest` |
| Admin role management | `admin/controller/AdminRoleController.java` | `admin/service/AdminRoleService.java` | `admin/dto/RoleAssignmentRequest.java`, `UserRolesResponse.java` | `user/entity/Role.java`, `user/repository/RoleRepository.java` | `AdminRoleIntegrationTest` |
| Admin user lifecycle | `admin/controller/AdminUserController.java` | `admin/service/AdminUserService.java` | `admin/dto/AdminUserPageResponse.java`, `UserStatusRequest.java`, `UserRolesResponse.java` | `user/repository/UserRepository.java`, `token/repository/RefreshTokenRepository.java` | `AdminUserIntegrationTest` |
| Sample resource server | `order-service/.../order/controller/OrderController.java` | — | `order-service/.../order/dto/*.java` | *(none — stateless)* | `OrderServiceSecurityTest` |

### How to Add an Endpoint Following Existing Patterns

1. **Choose the right service:** only auth/role/user-lifecycle endpoints belong in `auth-service`; business endpoints belong in a separate resource server like `order-service`.
2. **DTOs:** add immutable Java `record` types in `<feature>/dto/` with Jakarta Validation annotations (`@NotBlank`, `@Email`, `@Size`, `@NotNull`, `@MaxUtf8Bytes(72)`). Normalize emails/strings in compact constructors.
3. **Service:** keep transaction boundaries explicit (`@Transactional` / `@Transactional(readOnly = true)`). Throw the existing domain exceptions (`BadRequestException`, `ConflictException`, `ResourceNotFoundException`, `InvalidCredentialsException`, `EmailAlreadyExistsException`, `EmailNotVerifiedException`, `AccountDisabledException`) so `GlobalExceptionHandler` produces `ApiErrorResponse`.
4. **Controller & security:** map in `<feature>/controller/`. Protect admin routes with **both** `/admin/**` filter rules in `SecurityConfig` and `@PreAuthorize("hasRole('ADMIN')")`. Extract caller UUID from `@AuthenticationPrincipal Jwt jwt` via `UUID.fromString(jwt.getSubject())`.
5. **Spring Boot 4 / Jackson 3 imports:** use `tools.jackson.databind.ObjectMapper` (not `com.fasterxml.jackson.databind.ObjectMapper`) and `spring-boot-starter-webmvc` / `spring-boot-starter-webmvc-test`.
6. **Tests:** extend `AbstractIntegrationTest` in `auth-service` (use `nextClientIp()` for rate-limited endpoints) and verify success + error JSON shape (`status`, `error`, `message`, `timestamp`, optional `fieldErrors`). Run `(cd auth-service && ./mvnw test)` and `(cd order-service && ./mvnw test)`.

### Do-Not-Break Rules

- **Never log or return** passwords, password hashes, raw refresh tokens, raw email tokens, full email links, or Google ID tokens. Keep `BrevoSmtpEmailSender` token redaction intact.
- **Never accept `role` or `roles` from signup** — new users must always receive only `USER`.
- **Keep `forgot-password` and `resend-verification` responses uniform** (`200 OK` with identical message whether or not the account exists or is enabled).
- **Preserve atomic refresh rotation:** keep `PESSIMISTIC_WRITE` row locking in `RefreshTokenService.rotate` and `REQUIRES_NEW` revocation in `RefreshTokenRevocationService.revokeAllForUser` (called from non-transactional `AuthService.refresh`).
- **Preserve unverified-account Google linking safety:** wipe `password_hash`, revoke all refresh tokens, and mark `email_verified = true`.
- **Keep `auth-service` free of business logic** and keep `order-service` database-free and stateless.
- **Never flip `app.security.trust-forwarded-for` to `true` by default** or change CORS `allowedOrigins` to `*`.
- **Never add a hardcoded admin user or backdoor admin-creation endpoint.**
- **Never weaken password limits** (`>= 8` chars, `<= 72` UTF-8 bytes) or BCrypt strength `12`.

---

## 12. Differences Between `prompts/SPEC.md` and Actual Code

Where the original specification (`prompts/SPEC.md`) is ambiguous or differs from the implemented code, **this README documents the actual code**:

| Area | `prompts/SPEC.md` | Actual Code |
| --- | --- | --- |
| Package layout | Lists `user/{service,dto}` and `email/{entity,repository}` | User/auth logic lives in `auth/service/AuthService.java` and `admin/service/`; email token entities/repositories live in `token/`; `email/` contains only `email/service/` |
| `POST /auth/logout` response | Not specified | Always returns `204 No Content` with empty body; requires non-blank `refreshToken` JSON body |
| `GET /admin/users` pagination & sort | Mentions optional `?enabled, page, size` | Returns `{ items, page, size, totalElements, totalPages }`, sorted `createdAt ASC, id ASC`, default `size=20`, strict `1..100` validation (`400` if outside range) |
| `UserResponse` vs `UserRolesResponse` | Not separated | `/auth/signup` and `/auth/me` return `UserResponse` (no `enabled`); `/admin/**` returns `UserRolesResponse` (includes `enabled`) |
| `POST /auth/verify-email` on disabled user | Not explicitly specified | Consumes token and sets `email_verified = true` without checking `enabled`; disabled user is still blocked on login/refresh/me (`reset-password` *does* reject disabled users with `400`) |
| `POST /auth/login` password min length | Mentions min 8 chars globally | `LoginRequest` validates `@NotBlank` + `@MaxUtf8Bytes(72)` only (does not enforce `@Size(min = 8)` on login; signup and reset enforce min `8`) |
| `POST /auth/google` different `sub` conflict | Not explicitly specified | Returns `409 Conflict` (`"This account is already linked to a different Google account."`) |
| `POST /auth/google` rate limiting | Lists rate limit on signup, login, forgot-password, resend-verification | Matches spec exactly: `google` is **not** in the 5/min/IP shared bucket |
| `order-service` response shape | Says "returns a small sample list / the caller's identity" | Returns `{ caller: { id, email, roles }, orders: [ { id, item, status, amount } ] }`; `GET /public/ping` returns `{ status: "ok", service: "order-service" }` |
| `order-service` CORS | Not specified | No CORS config in `order-service`; only `auth-service` configures CORS (`FRONTEND_URL`) |
| Optional `APP_SECURITY_*` flags | Not in env var list | `app.security.trust-forwarded-for` (default `false`) and `app.security.rate-limit.requests-per-minute` (default `5`) exist in `application.yml` |
| `mail` health check | Not specified | `management.health.mail.enabled: false` in `auth-service` so missing/transient SMTP does not mark `/actuator/health` `DOWN` |
