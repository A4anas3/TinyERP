# FirstGear Driving School ERP (`driving-school`)

One Spring Boot application (a modular monolith) for FirstGear Driving School, Pune.
All modules share one process, one PostgreSQL database (`driving_school`), and one Flyway history. Each module owns its
own package and its own schema, and talks to the others only through `com.firstgear.shared`.

> **Current status:** Commit `f305c04` compiles and starts cleanly on an empty PostgreSQL 18 database (applying
> migrations V1, V2, V3, and V5). For the complete review, known flaws, and parallel work packages, see the
> [root README](../README.md). For `auth-service` endpoints and integration details, see
> [docs/AUTH_SERVICE.md](../docs/AUTH_SERVICE.md).

- Java 21, Spring Boot 3.4.5 (planned bump to 3.4.13 in WP0), Maven, PostgreSQL 18, Flyway
- Default port `8082` (`SERVER_PORT`, or `APP_PORT` in Compose), base path `/api/v1`, business timezone `Asia/Kolkata`

## 1. Modules

| Module | Package | Schema | Migration | Owns | Details |
|---|---|---|---|---|---|
| shared (foundation) | `com.firstgear.shared` | `common` | `V1__foundation.sql` | Security, settings, notifications, file storage, events, error and page formats | [MODULE_README.md](MODULE_README.md) |
| learner | `com.firstgear.learner` | `learner` | `V2__learner.sql` | Enquiries, learners, documents, courses, enrolments, licence cases, RTO tests, reviews | [MODULE_README.md](MODULE_README.md) |
| fleet | `com.firstgear.fleet` | `fleet` | `V3__fleet.sql` | Vehicles, papers, service, fuel, breakdowns, fines, usage log, monthly cost | [fleet/MODULE_README.md](src/main/java/com/firstgear/fleet/MODULE_README.md) |
| training | *not built yet (WP5/WP6)* | `training` (empty) | **V4 reserved** | Lessons, instructors, trials, test-day car, progress, mock tests | planned in [root README §8](../README.md#8-training-module-plan) |
| finance | `com.firstgear.finance` | `finance` | `V5__finance.sql` | GST invoices, payments, dues, expenses, payroll, dashboard, reports | [finance/MODULE_README.md](src/main/java/com/firstgear/finance/MODULE_README.md) |

Module rules:

- A module never imports another module's classes and never joins or references another module's schema.
- Modules communicate through the event records in `com.firstgear.shared.event`, handled by `@EventListener` in the
  publisher's transaction. If a listener fails, the whole operation rolls back.
- The one synchronous cross-module call is `com.firstgear.shared.api.TrainingApi`. `StubTrainingApi` answers `501`
  until the training module supplies a real bean.

### Event flow

Out of 19 domain events, **7 work fully, 3 are half connected, and 9 wait for the training module** (see
[root README §3.4](../README.md#34-events-between-modules) for the exact state of each event):

| Event | Published by | Handled by | State |
|---|---|---|---|
| `EnquiryCreated`, `EnquiryConverted` | learner | finance | Working |
| `GovernmentFeeAdded` | learner | finance | Working |
| `RtoTestResultRecorded` | learner | finance | Working (repeat result bug tracked as L19) |
| `BreakdownReported`, `VehicleCostRecorded` | fleet | finance | Working |
| `LearnerBalanceChanged` | finance | learner | Working |
| `EnrolmentActivated`, `EnrolmentCancelled`, `LearnerContactChanged` | learner | finance, training | Half (training side missing) |
| `LearnerLicenceChanged` | learner | training | Published, no listener yet |
| `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain` | fleet | training | Published, no listener yet |
| `TrialUpdated` | training | learner | Listener ready, no publisher yet |
| `LessonStarted`, `LessonsReassigned` | training | fleet | Listener ready, no publisher yet |
| `LessonClosed` | training | learner, fleet, finance | Listeners ready, no publisher yet |
| `MockReadinessChanged` | training | learner | Listener ready, no publisher yet |

## 2. How to run

Prerequisites: JDK 21, Maven 3.6.3+, Docker (with Compose v2), and `openssl`.

### Option A: Docker Compose (recommended full stack)

From the **repository root**:

```bash
cp .env.example .env
# Edit .env: set DB_USERNAME, DB_PASSWORD, and STORAGE_SIGNING_SECRET (openssl rand -hex 32)
./scripts/make-keys.sh
docker compose up -d
```

- `docker/init-db.sh` creates both `auth_db` and `driving_school` automatically on an empty PostgreSQL volume.
  The database user must be allowed to create schemas and the `pgcrypto`, `pg_trgm`, and (for V4) `btree_gist` extensions.
- Compose passes a dedicated `DB_URL` to each service (`auth_db` for `auth-service`, `driving_school` for
  `driving-school`), and mounts the named volume `driving_school_files` at `/app/data/private-storage`.
- Every host port is configurable in `.env` (`DB_PORT`, `AUTH_PORT`, `APP_PORT`, `FRONTEND_PORT`,
  `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`). On a shared server, uncomment the `8211`-range block in `.env.example`.
- Add `--profile dev` to start Mailpit as well.
- **Note:** `frontend/` is built in parallel by WP7. Until `frontend/` exists, start the backends and DB with:
  `docker compose up -d postgres auth-service driving-school`.

### Option B: Run locally on the host with dev tokens (no `auth-service` needed)

Start a standalone database or use Compose's Postgres (`docker compose up -d postgres`), then run from `driving-school/`:

```bash
openssl rand -hex 32 > /tmp/fg-secret

SERVER_PORT=8211 \
DB_URL=jdbc:postgresql://localhost:5434/driving_school \
DB_USERNAME=your_db_username \
DB_PASSWORD=your_db_password \
AUTH_JWK_SET_URI= \
AUTH_HMAC_SECRET="$(cat /tmp/fg-secret)" \
AUTH_ISSUER=http://firstgear.local \
STORAGE_ROOT_DIR=/tmp/firstgear-files \
STORAGE_SIGNING_SECRET="$(openssl rand -hex 32)" \
mvn spring-boot:run
```

`AUTH_JWK_SET_URI` must be present and **empty** for the HS256 test key to be used. Mint a token with
[scripts/dev-token.py](../scripts/dev-token.py):

```bash
TOKEN=$(../scripts/dev-token.py OWNER owner@example.test)
curl -H "Authorization: Bearer $TOKEN" http://localhost:8211/api/v1/courses
```

### Option C: Run locally on the host with `auth-service`

Use `AUTH_DB_URL` for `auth-service` and `APP_DB_URL` for `driving-school` from `.env` — **never pass the same
`DB_URL` to both services**.

```bash
set -a; source ../.env; set +a
SERVER_PORT="${APP_PORT:-8082}" \
DB_URL="${APP_DB_URL}" \
DB_USERNAME="${DB_USERNAME}" \
DB_PASSWORD="${DB_PASSWORD}" \
AUTH_ISSUER="${AUTH_ISSUER}" \
AUTH_JWK_SET_URI="${AUTH_JWK_SET_URI}" \
STORAGE_SIGNING_SECRET="${STORAGE_SIGNING_SECRET}" \
mvn spring-boot:run
```

Add `-Dspring-boot.run.profiles=dev` for debug logging.

Check health and docs:

- Health: `http://localhost:<APP_PORT>/actuator/health`
- Swagger UI: `http://localhost:<APP_PORT>/swagger-ui.html`
- Validation script (from repo root): `./scripts/check.sh`

### Configuration

All settings are in `src/main/resources/application.yml` (see also [root README §5.4](../README.md#54-settings-of-driving-school)):

| Variable | Default | Purpose |
|---|---|---|
| `SERVER_PORT` | `8082` | HTTP port (`APP_PORT` maps to it in Compose) |
| `DB_URL` | `jdbc:postgresql://localhost:5432/driving_school` | JDBC URL (`APP_DB_URL` in `.env.example`) |
| `DB_USERNAME`, `DB_PASSWORD` | `postgres`, `postgres` | Database credentials |
| `AUTH_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | Public keys of `auth-service` (empty = HS256 dev fallback) |
| `AUTH_ISSUER` | `http://localhost:8081` | Must equal `JWT_ISSUER` in `auth-service` exactly |
| `AUTH_AUDIENCE` | blank | Checked only when set (`auth-service` sends no `aud`) |
| `AUTH_ROLE_CLAIM_PATH` | `roles` | Claim holding application role(s) |
| `AUTH_HMAC_SECRET` | blank | HS256 fallback, used only when `AUTH_JWK_SET_URI` is empty |
| `AUTH_ROLE_MAP_ADMIN`, `AUTH_ROLE_MAP_USER` | *(pending WP0/R1)* | **Keep blank** — mapping `USER`→`STAFF` exposes private data (see root README R1) |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed CORS origin |
| `ALLOWED_ORIGINS` | *(pending WP1/D7)* | Comma-separated CORS list (passed through in Compose) |
| `STORAGE_ROOT_DIR` | `./data/private-storage` | Private file storage (named volume in Compose) |
| `STORAGE_SIGNING_SECRET` | insecure placeholder | Signs file links. **Always override with `openssl rand -hex 32`** |
| `STORAGE_UPLOAD_TTL_SECONDS`, `STORAGE_DOWNLOAD_TTL_SECONDS` | `900`, `300` | Lifetime of signed file links |
| `NOTIFICATION_POLL_INTERVAL_MS` | `60000` | Notification sender interval |
| `LICENCE_REMINDER_CRON` | `0 0 8 * * *` | Licence reminder cron (`Asia/Kolkata`) |

After first startup, the `OWNER` should set `school_name`, `school_address`, `school_gstin`, `breakdown_alert_phone`,
and `breakdown_alert_email` via `PATCH /api/v1/settings/{key}`. They start blank in a new database.

### Scheduled jobs (`Asia/Kolkata`)

| Time | Module | Job |
|---|---|---|
| every minute | shared | Send pending notifications |
| 02:00 | finance | Recalculate the last 35 days of money summaries |
| 06:05 | fleet | Block vehicles with expired insurance; paper and service reminders (planned move to 00:05 in WP3/F3) |
| 08:00 | learner | Licence expiry and eligibility reminders |
| 08:30 | finance | Due-payment reminders |
| 19:00 | fleet | Extend unresolved breakdowns to the next day |

## 3. Authentication

This app has no login, users, or passwords. `auth-service` issues RS256 access tokens (documented in
[docs/AUTH_SERVICE.md](../docs/AUTH_SERVICE.md)), and this app verifies them:

1. The client logs in at `auth-service` (`POST /auth/login`) and sends `Authorization: Bearer <accessToken>` here.
2. Signature is verified against `AUTH_JWK_SET_URI`, then issuer and expiry.
3. Roles come from the `roles` claim. At least one of `OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`, `PARENT` is required.
4. Learners, parents, and instructors are matched to their records by the token's `email`.

Public paths (no Bearer token required): `/actuator/health`, `/actuator/info`, Swagger UI / OpenAPI docs,
`/api/v1/enrolment-forms/**`, `/api/v1/shared-reports/**`, and `/api/v1/files/content/**`. The last three are guarded
by short-lived signed/one-time tokens in the URL.

### Role bootstrap note

Until the five roles (`OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`, `PARENT`) are seeded in `auth_db` and assigned to
users, standard `auth-service` tokens get `401` from `driving-school`. Use `scripts/dev-token.py` (Option B above) for
local testing until then (see root README decision 10).

## 4. Migration order

All files live in `src/main/resources/db/migration`; Flyway history table is `common.flyway_schema_history`.

| Order | File | Creates |
|---|---|---|
| 1 | `V1__foundation.sql` | `pgcrypto`, `pg_trgm`, all 5 schemas, `common` tables, 23 settings |
| 2 | `V2__learner.sql` | 10 learner tables, 4 courses |
| 3 | `V3__fleet.sql` | 8 fleet tables, 12 cars, 6 scooters and their papers |
| 4 | *V4 reserved for training (WP5)* | not added yet |
| 5 | `V5__finance.sql` | 12 finance tables, FY 2026-27 number series |

Later work packages add `V6`–`V11` (see [root README §11.4](../README.md#114-migration-numbers)).
`spring.flyway.out-of-order` is `true` while `V4` is pending. Hibernate runs with `ddl-auto: validate`.

## 5. Contracts aligned during the merge

Fleet and finance were aligned to `com.firstgear.shared` during the initial merge:

| Area | Earlier assumption | Aligned contract |
|---|---|---|
| `PageResponse`, `ErrorResponse` | `shared.dto` | `shared.dto.response` (`fieldErrors` list of `{field, message}`) |
| Current user | `CurrentUser` bean | `CurrentUserProvider` returning `CurrentUser` record (`role()` enum) |
| Rule violations | `BusinessRuleException` | `BadRequestException` (400) |
| Settings | `getValue` | `getString` |
| Notifications | `queueUrgent`, `queueNormal` | `enqueue(EnqueueCommand)` |
| `VehicleCostRecorded` | delta vs total | carries both; finance stores `newAmount` (`0.00` on delete) |
| `GovernmentFeeAdded` | listener-built ref | uses event `sourceRef` |
| `LessonsReassigned` | parsed from `sourceRef` | uses `breakdownId` |

Planned contract updates owned by WP0 (frozen after WP0 merges): see
[root README §7.2 (E1, E2, E5, S11) and WP0](../README.md#wp0-land-the-waiting-fixes-and-freeze-the-contracts).
Module-specific implementation notes are in:

- [MODULE_README.md](MODULE_README.md) (shared + learner)
- [src/main/java/com/firstgear/fleet/MODULE_README.md](src/main/java/com/firstgear/fleet/MODULE_README.md) (fleet)
- [src/main/java/com/firstgear/finance/MODULE_README.md](src/main/java/com/firstgear/finance/MODULE_README.md) (finance)

## 6. Verification

Run from the repository root:

```bash
./scripts/check.sh          # shell/python syntax, compose config, auth-service + driving-school tests, frontend
./scripts/check.sh --fast   # syntax + compose config only
```

See [root README §6](../README.md#6-what-was-checked-and-how) for what was verified during the review and
[§10](../README.md#10-tests) for the required module and training tests.
