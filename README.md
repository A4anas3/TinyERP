# FirstGear Driving School Management System

One plan for the whole project: what it is, what works, every known flaw with its fix, and how several agents can finish it in parallel.

| | |
|---|---|
| **Reviewed on** | 26 December 2026, IST |
| **Code reviewed** | branch `main`, commit `f305c04`, plus the 43 uncommitted files in `driving-school/` |
| **Compared with** | the problem PDF, plans 00, 01, 02 and 04, `REMAINING_FLOWS.md`, and all module README files |
| **Not available** | plan 03 (Training). It was never provided, so section 8 is a new plan made from the PDF and the other plans |

> **Looking for the login service guide?** The full `auth-service` reference (endpoints, token refresh, Google login) is preserved at [docs/AUTH_SERVICE.md](docs/AUTH_SERVICE.md) (restored from `git show f305c04:README.md`).

## Contents

1. [Read this first](#1-read-this-first)
2. [Project overview](#2-project-overview)
3. [Architecture](#3-architecture)
4. [Status of the 11 components](#4-status-of-the-11-components)
5. [How to run](#5-how-to-run)
6. [What was checked, and how](#6-what-was-checked-and-how)
7. [All flaws, by severity](#7-all-flaws-by-severity)
8. [Training module plan](#8-training-module-plan)
9. [Frontend plan](#9-frontend-plan)
10. [Tests](#10-tests)
11. [Work packages for parallel agents](#11-work-packages-for-parallel-agents)
12. [Decisions needed](#12-decisions-needed)
13. [Reference](#13-reference)

---

# 1. Read this first

**The base is good, but it is not ready to demo.** Login works. Enquiry, enrolment, signing, billing, payment, vehicle papers, breakdowns and the owner's reports all exist in the backend.

What stops a demo today:

| # | Blocker | Flaw ID |
|---|---|---|
| 1 | **Training is missing.** No instructors, timetable, lessons, progress or mock tests. This is the heart of a driving school | T0 |
| 2 | **There is no frontend** | U0 |
| 3 | **Six list screens return error 500**, including enquiries, learners and vehicles | X1 to X6 |
| 4 | **43 files of unfinished fixes are not committed and do not compile** (one missing import) | W1 |
| 5 | **There are no automated tests** in `driving-school` | Q0 |
| 6 | **Private data can leak:** staff can see salaries, and a learner can open another person's file if they know its path | M5, L11, S1 |

**What to do first:** run package WP0 alone. It lands the waiting fixes and freezes the shared contracts. After that, eight packages can run at the same time ([section 11](#11-work-packages-for-parallel-agents)).

**If time is short,** do WP0, WP2, WP3, WP4, WP5, WP7, then WP8 and WP12. That shows the main story: first call, enrolment, lesson, bill, owner's numbers.

---

# 2. Project overview

## 2.1 The problem

FirstGear is a driving school in Pune with about 120 new learners a month, 12 dual-control cars, 6 scooters and 10 instructors. Today it runs on paper, calls and memory.

| Course | Price | What is included |
|---|---|---|
| Two-Wheeler | ₹3,500 | 10 lessons of 30 minutes, road signs class |
| Car Learner | ₹7,500 | 20 lessons of 45 minutes, home pick-up, theory, 4 simulator sessions |
| Car + Licence | ₹10,500 | Car Learner, plus licence forms, RTO test booking, school car on test day |
| Refresher | ₹700 per lesson | 1-hour lessons for people who already have a licence |

## 2.2 The six stories the app must cover

| Story in the PDF | What the app must do | State |
|---|---|---|
| A nervous beginner calls | Save the enquiry, book a trial, convert without typing again, take documents once, sign on the phone | Mostly built. The trial needs Training |
| The 7 AM rush | Free slots, booking and moving lessons, no double booking, countdown of 20 lessons, sick instructor, car at the garage | **Missing** |
| Clutch, brake and the hill start | Lesson notes on the phone, progress for any instructor and the parent, mock tests | **Missing** |
| From learner's licence to test day | 30-day wait, 6-month expiry, RTO test, retest, review, next course | Built, with gaps. The test-day car needs Training |
| "Car 7 won't start!" | Vehicle papers, services, fuel, fines, breakdown alert, lessons move to another car | Built, except moving the lessons |
| The owner at month end | Income, dues, GST bill, instructor pay, reports to share | Built, with money errors. Pay needs lessons |

## 2.3 Who uses it

| Role | What they do |
|---|---|
| OWNER | Everything, including payroll, reports, settings and prices |
| STAFF | Enquiries, learners, licence, timetable, fleet, bills and payments. **No** payroll, salary or owner's dashboard |
| INSTRUCTOR | Own timetable, own lessons, lesson notes, breakdown report, own hours and pay |
| LEARNER | Own bookings, progress, mock tests, licence, bills |
| PARENT | The child's progress, licence and bills, only if the learner allowed it |

**Note on login:** `auth-service` is good and is not part of this plan. These five roles will be added to its roles table later. Nothing in `auth-service` should be changed by the packages below.

---

# 3. Architecture

## 3.1 The parts

```
        Browser / phone  (React app - MISSING)
             |                        |
        login, refresh          Authorization: Bearer <token>
             |                        |
     +---------------+        +-----------------------------------------------+
     | auth-service  |        | driving-school   (one Spring Boot app)        |
     | port 8081     | JWKS   | port 8082, base path /api/v1                  |
     | Spring Boot 4 |<-------| shared | learner | fleet | training* | finance |
     | GOOD          | public |   ^        |  events in the same transaction | |
     +------+--------+ keys   |   +--------+---------+----------+-----------+ |
            |                 +-----------------------+-----------------------+
     PostgreSQL auth_db                PostgreSQL driving_school
                                       schemas: common, learner, fleet,
                                                training*, finance
     * training = empty schema, no code yet
```

- **`driving-school` is a modular monolith:** one app, one database, one schema per module.
- **`auth-service` is separate.** It signs tokens. `driving-school` only checks the signature with the public key.
- **Times:** everything is Asia/Kolkata (IST).

## 3.2 Folders

```
merge-work/
├── README.md               this file
├── auth-service/           login service. Do not change
├── driving-school/
│   ├── README.md           merge notes (partly out of date, see D9)
│   ├── MODULE_README.md    shared + learner
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/firstgear/
│       │   ├── shared/     74 files: security, settings, notifications, files, events, TrainingApi
│       │   ├── learner/    103 files: enquiries, enrolment, licence, RTO tests
│       │   ├── fleet/      85 files: vehicles, papers, services, fuel, fines, breakdowns
│       │   └── finance/    100 files: bills, payments, payroll, expenses, reports
│       └── resources/db/migration/   V1, V2, V3, V5 (V4 is kept for training)
├── docker-compose.yml      PostgreSQL + Mailpit only
└── .env.example
```

## 3.3 Rules every module must keep

1. **A module reads and writes only its own schema.** No joins or foreign keys to another schema.
2. **Modules talk by events** (`com.firstgear.shared.event`). Listeners run in the same transaction.
3. **One direct call is allowed:** `com.firstgear.shared.api.TrainingApi`, for answers that are needed at once.
4. **Two kinds of copied columns.** *Live copies* (name, phone) are updated by events. *Snapshots* (price on a bill, name on an old enrolment) never change.
5. **Controllers use DTO records only**, never entities. Fields that one role must not see go in a separate DTO.
6. **Every list is paged** and returns `PageResponse`. Every error returns `ErrorResponse`.
7. **Money** is `BigDecimal` with 2 decimals. **Every save** carries `version` to stop two people overwriting each other.
8. **Filter in the database**, never in Java lists. No query inside a loop.
9. **No wildcard imports.** Use Lombok and constructor injection.

## 3.4 Events between modules

Plan 00 lists 19 events. **7 work fully, 3 are half connected, 9 are not connected.** Every missing side belongs to Training.

| Event | From → to | State |
|---|---|---|
| `EnquiryCreated` | learner → finance | Works |
| `EnquiryConverted` | learner → finance | Works |
| `GovernmentFeeAdded` | learner → finance | Works |
| `RtoTestResultRecorded` | learner → finance | Works, but a repeated result counts twice (L19) |
| `BreakdownReported` | fleet → finance | Works |
| `VehicleCostRecorded` | fleet → finance | Works |
| `LearnerBalanceChanged` | finance → learner | Works |
| `LearnerContactChanged` | learner → finance, training | Half: training side missing |
| `EnrolmentActivated` | learner → finance, training | Half: no lesson package is made |
| `EnrolmentCancelled` | learner → finance, training | Half: future lessons are not cancelled |
| `LearnerLicenceChanged` | learner → training | Sent, nobody listens |
| `VehicleSaved` | fleet → training | Sent, nobody listens |
| `VehicleUnavailable` | fleet → training | Sent, nobody listens |
| `VehicleAvailableAgain` | fleet → training | Sent, nobody listens |
| `TrialUpdated` | training → learner | Listener ready, nobody sends |
| `LessonStarted` | training → fleet | Listener ready, nobody sends |
| `LessonClosed` | training → fleet, learner, finance | Listeners ready, nobody sends |
| `LessonsReassigned` | training → fleet | Listener ready, nobody sends |
| `MockReadinessChanged` | training → learner | Listener ready, nobody sends |

## 3.5 Jobs (IST)

| When | Job | Module |
|---|---|---|
| Every minute | Send waiting notifications | shared |
| 02:00 | Recheck 35 days of money totals | finance |
| 06:05 | Papers, services, expired insurance | fleet |
| 08:00 | Licence reminders and expiry | learner |
| 08:30 | Fee reminders | finance |
| 19:00 | Keep broken vehicles blocked for the next day | fleet |
| *Missing* | Day-before lesson reminder, lessons not closed, finished packages | training |

---

# 4. Status of the 11 components

The plans do not define a list of 11, so this is the split used here.

| # | Component | Status | What works | What is missing |
|---|---|---|---|---|
| 1 | `auth-service` (login) | **Built** | Sign-up, login, Google, refresh, admin API. 34 of 34 tests passed in the earlier check | Nothing to fix. Roles will be added to the roles table later |
| 2 | Shared base (security, settings, errors, paging) | **Built, with gaps** | Token check, settings, one error format | Setting values are not checked, no rate limit, some errors return 500 |
| 3 | Learner and licence | **Partial** | Enquiry, convert, enrol, sign, licence dates, RTO tests, reviews | 3 broken lists, no trial, duplicate enrolments allowed, some screens have no endpoint |
| 4 | Fleet | **Partial** | Vehicles, papers, services, fuel, breakdowns, fines, costs | 3 broken lists, lessons do not move, instructors cannot pick a vehicle |
| 5 | **Training** | **Missing** | Empty schema, event classes, one interface and a stub that answers 501 | Everything else |
| 6 | Finance and reports | **Partial** | Bills, payments, refunds, expenses, dashboard, 8 reports in 4 formats | GST off by a paisa, salaries visible to staff, no corrected bill, payroll has no lesson data |
| 7 | Database and migrations | **Partial** | V1, V2, V3, V5 run on an empty PostgreSQL 18. V6 waits, uncommitted | V4 (training), some unique rules and indexes |
| 8 | Events between modules | **Partial** | 7 of 19 work | 3 half connected, 9 not connected, 2 event records need more fields |
| 9 | Notifications and files | **Partial** | Queue, retry, inbox, signed file links | No real SMS, WhatsApp or email. File links are not tied to a person |
| 10 | **Frontend** | **Missing** | — | All screens for all roles |
| 11 | Tests, deployment, demo data | **Missing** | Test libraries are in `pom.xml` | No tests in `driving-school`, no Dockerfiles, no demo data |

**Count:** 2 built, 6 partial, 3 missing.

---

# 5. How to run

## 5.1 Before you start

- Java 21, Maven, Docker.
- **The working folder does not compile today** (W1). Until WP0 is done, run the committed code from a separate folder:

```bash
# from merge-work/
git worktree add ../run-head f305c04
cd ../run-head/driving-school
```

- **On this server these ports are taken:** 5432, 5433, 6379, 8000 to 8002, 8025, 8080, 8081, 8082, 5173 to 5175. The commands below use free ones: 5434 for the database and 8090 for the app.

## 5.2 Quick start: `driving-school` only, with test tokens

Use this to work on the backend without the login service. These exact steps were run in this review and worked.

**Step 1. Start a database**

```bash
docker run -d --name firstgear-pg \
  -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=driving_school \
  -p 127.0.0.1:5434:5432 postgres:18-alpine
```

**Step 2. Build and start the app**

```bash
mvn -DskipTests package
openssl rand -hex 32 > /tmp/fg-secret      # test signing key, never commit it

SERVER_PORT=8090 \
DB_URL=jdbc:postgresql://127.0.0.1:5434/driving_school \
DB_USERNAME=postgres DB_PASSWORD=devpass \
AUTH_JWK_SET_URI= \
AUTH_HMAC_SECRET=$(cat /tmp/fg-secret) \
AUTH_ISSUER=http://firstgear.local \
STORAGE_ROOT_DIR=/tmp/firstgear-files \
STORAGE_SIGNING_SECRET=$(openssl rand -hex 32) \
java -jar target/driving-school-0.1.0-SNAPSHOT.jar
```

`AUTH_JWK_SET_URI` must be present and **empty**. Only then is the test key used. Flyway creates all tables by itself.

**Step 3. Make a token for any role**

Use [`scripts/dev-token.py`](scripts/dev-token.py) (reads `/tmp/fg-secret` by default, or `AUTH_HMAC_SECRET` / `--secret-file`):

```bash
TOKEN=$(./scripts/dev-token.py OWNER owner@example.test)
curl -H "Authorization: Bearer $TOKEN" http://localhost:8090/api/v1/courses
```

Roles: `OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`, `PARENT`. A learner token must use the same email that staff saved on the learner.

**Step 4. Open it from another device** (Tailscale):

- Health: `http://100.85.230.18:8090/actuator/health`
- Swagger: `http://100.85.230.18:8090/swagger-ui.html`

## 5.3 Full start with Docker Compose or `auth-service`

### Docker Compose (one-command setup)

```bash
# from repo root
cp .env.example .env                       # set DB_USERNAME, DB_PASSWORD, STORAGE_SIGNING_SECRET
./scripts/make-keys.sh                     # creates keys/private.pem and keys/public.pem (gitignored)
docker compose up -d                       # starts postgres, auth-service, driving-school, frontend
```

- `docker/init-db.sh` creates both `auth_db` and `driving_school` automatically when the PostgreSQL volume is empty (D1).
- Each service receives its own `DB_URL` pointing to `postgres:5432` (D2). Host runs use `AUTH_DB_URL` and `APP_DB_URL` from `.env`.
- Uploaded files are persisted in the named Docker volume `driving_school_files` (`/app/data/private-storage`).
- Every published port is configurable in `.env` (`DB_PORT`, `AUTH_PORT`, `APP_PORT`, `FRONTEND_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`). On a shared server where default ports are busy, uncomment the `8211`-range block in `.env.example` (e.g. `APP_PORT=8211`, `AUTH_PORT=8212`, `FRONTEND_PORT=8213`, `DB_PORT=5434`).
- Auth emails use HTTPS. Set `BREVO_API_KEY` and a verified `MAIL_FROM` in the auth process environment. Mailpit is optional for driving-school SMTP.
- **Assumption (frontend):** `docker/frontend.Dockerfile` targets the React + Vite layout in [section 9](#9-frontend-plan). Until WP7 merges `frontend/`, run `docker compose up -d postgres auth-service driving-school`.
- Dockerfiles live under `docker/` (`auth-service.Dockerfile`, `driving-school.Dockerfile`, `frontend.Dockerfile`). `auth-service/` is not modified.
- Note: on this shared host, leftover container `fgtest-pg` (port `55432`) was reported running (D10) — ask its owner before removing it.

### Optional: TinyAI and WhatsApp

Both are off by default. The ERP works without them.

**TinyAI** is the "TinyAI" item in the sidebar for every school role. It answers questions from live ERP data and never changes records. Owner and staff can ask about the school; instructors, learners and parents only about their own records.

```bash
# .env: set LITELLM_MASTER_KEY and SARVAM_API_KEY
docker compose --profile ai up -d --build
curl http://localhost:8000/health          # erp and llm should both be "up"
```

**WhatsApp** sends ERP notifications through a linked WhatsApp account.

```bash
# .env: set WHATSAPP_BRIDGE_URL=http://whatsapp:8080 and WHATSAPP_BRIDGE_API_KEY
docker compose --profile whatsapp up -d --build
curl http://localhost:8080/health
```

Open `http://localhost:8080`, use the key as the password (any user name), and scan the QR code. Until a phone is linked, WhatsApp notifications fail and are retried like any other failed notification. More in [whatsapp-server/README.md](whatsapp-server/README.md) and [odoo-preagent/README.md](odoo-preagent/README.md).

`VITE_TINYAI_BASE_URL` is built into the frontend. After changing it, run `docker compose up -d --build frontend`.

### Running both backends directly on the host

```bash
# from repo root
cp .env.example .env                       # set DB_USERNAME, DB_PASSWORD, STORAGE_SIGNING_SECRET
./scripts/make-keys.sh

docker compose --profile dev up -d postgres mailpit

# auth-service (uses AUTH_DB_URL, not a shared DB_URL). Use full paths for the keys.
set -a; source .env; set +a
export JWT_PRIVATE_KEY_PATH="$(pwd)/keys/private.pem"
export JWT_PUBLIC_KEY_PATH="$(pwd)/keys/public.pem"
(cd auth-service && SERVER_PORT="${AUTH_PORT:-8081}" DB_URL="${AUTH_DB_URL}" ./mvnw spring-boot:run)

# driving-school, in a second terminal (uses APP_DB_URL)
SERVER_PORT="${APP_PORT:-8082}" \
DB_URL="${APP_DB_URL}" \
DB_USERNAME="${DB_USERNAME}" DB_PASSWORD="${DB_PASSWORD}" \
AUTH_JWK_SET_URI="${AUTH_JWK_SET_URI}" \
AUTH_ISSUER="${AUTH_ISSUER}" \
STORAGE_SIGNING_SECRET="${STORAGE_SIGNING_SECRET}" \
mvn -f driving-school/pom.xml spring-boot:run
```

- `AUTH_ISSUER` must be exactly the same text as `JWT_ISSUER`.
- Until the five roles are in the roles table, a normal login token gets 401 from `driving-school`. That is expected. Use test tokens (5.2) until then.
- Run automated validation (shell/Python syntax, Compose config, both Maven builds/tests, and frontend lint/build when present) with `./scripts/check.sh` (or `./scripts/check.sh --fast` for static checks only).

## 5.4 Settings of `driving-school`

| Variable | Default | Note |
|---|---|---|
| `SERVER_PORT` | 8082 | |
| `DB_URL` | `jdbc:postgresql://localhost:5432/driving_school` | Same name as in `auth-service` (D2) |
| `DB_USERNAME`, `DB_PASSWORD` | `postgres`, `postgres` | |
| `AUTH_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | Empty = use the test key |
| `AUTH_ISSUER` | `http://localhost:8081` | Must equal `JWT_ISSUER` |
| `AUTH_AUDIENCE` | empty | Not checked when empty |
| `AUTH_ROLE_CLAIM_PATH` | `roles` | |
| `AUTH_HMAC_SECRET` | empty | Test only |
| `AUTH_ROLE_MAP_ADMIN`, `AUTH_ROLE_MAP_USER` | `OWNER`, `STAFF` | Only in the uncommitted code. **Unsafe default, see R1** |
| `FRONTEND_URL` | `http://localhost:3000` | The only web address allowed to call the API |
| `STORAGE_ROOT_DIR` | `./data/private-storage` | |
| `STORAGE_SIGNING_SECRET` | a known text | **Always set your own (S5)** |
| `STORAGE_UPLOAD_TTL_SECONDS`, `STORAGE_DOWNLOAD_TTL_SECONDS` | 900, 300 | |
| `NOTIFICATION_POLL_INTERVAL_MS` | 60000 | |
| `LICENCE_REMINDER_CRON` | `0 0 8 * * *` | |
| `WHATSAPP_BRIDGE_URL`, `WHATSAPP_BRIDGE_API_KEY` | empty | Empty URL = WhatsApp messages are only logged |
| `MAIL_HEALTH_ENABLED` | `false` | `true` makes `/actuator/health` fail when the mail server is down |

**After the first start,** the OWNER should fill these settings (`PATCH /api/v1/settings/{key}`): `school_name`, `school_address`, `school_gstin`, `breakdown_alert_phone`, `breakdown_alert_email`. They are empty in a new database. Without the GSTIN, a bill is not a proper GST bill.

---

# 6. What was checked, and how

Tests were done in a temporary copy with a throwaway database. The repo and the 43 uncommitted files were not touched.

| Check | Result |
|---|---|
| Committed code (`f305c04`): build | Passes |
| Committed code: start on an empty PostgreSQL 18 | Passes in about 23 seconds. V1, V2, V3 and V5 run |
| Uncommitted code: build | **Fails.** `TrainingEventListener.java:98` uses `Instant` without an import |
| Uncommitted code with that one import added | Builds and starts. V6 runs |
| Around 60 `GET` calls on both versions | The six list errors are in **both** versions |
| Fix for the six lists (section 7.1) | Tried in the copy. **All six then return 200**, with and without filters |
| Money, privacy, file and parallel-click flows | Run on the committed code. Results are in section 7 |
| No-double-booking SQL (section 8.4) | Run on PostgreSQL 18. It allows back-to-back lessons and refuses clashes |
| `auth-service` tests | Not run now. 34 of 34 passed in the earlier check |

**Words used in the tables below**

- **Run** = seen in the running app during this review. **Earlier** = seen running in the earlier check (`REMAINING_FLOWS.md`). **Read** = found by reading the code only.
- **Waiting** = is a fix already written in the 43 uncommitted files? "Yes" does not mean it is tested.
- **WP** = the work package that owns it.
- IDs with S, L, F, M, E, D and X keep the same meaning as in `REMAINING_FLOWS.md`. Higher numbers are new.
- Class names are under `driving-school/src/main/java/com/firstgear/`.

---

# 7. All flaws, by severity

| Severity | Meaning |
|---|---|
| **Critical** | Blocks the demo, or leaks private data |
| **High** | Wrong money, lost work, a security hole, or a main flow that breaks |
| **Medium** | A real gap, but the main flow still works |
| **Low** | Clean-up or small comfort |

## 7.1 Critical

### T0. The Training module does not exist (WP5, WP6)

- **Where:** no `com.firstgear.training` package, no `V4__training.sql`. Only `shared/api/StubTrainingApi`, which answers 501.
- **Effect:** no instructors, timetable, booking, lesson countdown, progress, theory, simulator or mock tests. Because no lesson exists, these also stay empty: payroll, instructor hours, extra-lesson bills, trial lessons, test-day car, usage log, and tracing a fine to a driver.
- **Fix:** build it as described in [section 8](#8-training-module-plan).
- **Proof:** Run. `POST /enquiries/{id}/trial` answers 501.

### U0. There is no frontend (WP7 to WP10)

- **Effect:** nobody can use the app. The PDF asks for signing on a phone, lesson notes on a phone, and learners booking by themselves.
- **Fix:** React + Vite app in a new `frontend/` folder, as in [section 9](#9-frontend-plan).

### X1 to X6. Six list screens return error 500 (WP2, WP3)

| ID | Call | Fails when | WP |
|---|---|---|---|
| X1 | `GET /enquiries` | Every combination tried | WP2 |
| X2 | `GET /learners` | No search text | WP2 |
| X3 | `GET /vehicles` | No search text | WP3 |
| X4 | `GET /vehicles/{id}/fuel` | Every combination tried | WP3 |
| X5 | `GET /vehicles/{id}/usage` | Every combination tried | WP3 |
| X6 | `GET /licence-cases?expiringInDays=30` | That filter is used | WP2 |

- **Cause:** the queries use `:x IS NULL OR ...`. When the filter is empty, PostgreSQL cannot tell its type (`could not determine data type of parameter`, `function lower(bytea) does not exist`).
- **It can hide.** X2 and X3 depend on the first call after a restart. If the first call has search text, later empty calls also work. If the first call is empty, they fail until the next restart. So a screen can work in practice and fail in the demo. **Always test right after a restart, with an empty filter first.**
- **Waiting:** No.
- **Fix that was tried and works** (8 files):

| Filter type | Do this | Files |
|---|---|---|
| Text | Replace every `:q` with `cast(:q as String)`, and `:search` with `cast(:search as String)` | `EnquiryRepository`, `LearnerRepository`, `VehicleRepository` |
| Date on a column that is never empty | `f.filledAt >= COALESCE(:fromAt, f.filledAt)` and the same for `toAt` | `FuelLogRepository`, `VehicleUsageLogRepository` |
| Date on a column that can be empty | Add a boolean, such as `:filterByExpiry = false OR lc.llExpiresOn <= :expiresOnOrBefore`. The service passes `date != null` and a dummy date (`LocalDate.EPOCH`, `Instant.EPOCH`) when there is no filter | `LicenceCaseRepository`, `EnquiryRepository`, and their callers `LicenceCaseService`, `EnquiryService` |

- **Do not** use `cast(:date as Instant)` for dates. It was tried. It still gives 500, and it also breaks `GET /licence-cases` without a filter.
- **Done when:** a test calls each list with no filter, with each single filter, and with all filters.

### W1. 43 files of fixes are not committed and do not compile (WP0)

- **Where:** 41 changed files and 2 new ones (`V6__plan_alignment.sql`, `MyRtoTestResponse.java`), all in `driving-school/`.
- **Effect:** about 25 good fixes are not in use, and anyone who builds this folder gets an error.
- **Fix:** add `import java.time.Instant;` to `fleet/listener/TrainingEventListener.java`, fix R1 below, review the diff, commit.
- **Proof:** Run. With the import added, it builds and starts.

### R1. The waiting code gives public sign-ups STAFF rights (WP0)

- **Where:** `application.yml`, `app.security.role-mapping`, only in the uncommitted code. `USER` becomes `STAFF` and `ADMIN` becomes `OWNER`.
- **Effect:** every public sign-up gets `USER`, so any stranger could open learners, bills and payments.
- **Fix:** change both defaults to blank (`${AUTH_ROLE_MAP_ADMIN:}` and `${AUTH_ROLE_MAP_USER:}`). Real roles will come from the roles table later. This is a `driving-school` setting; `auth-service` is not involved.
- **Proof:** Run. A `USER` token listed learners and was treated as `STAFF`.

### M5. Staff can see and change salaries (WP4)

- **Where:** `finance/service/ExpenseService` (`listExpenses`, `createExpense`, `updateExpense`).
- **Effect:** paying a salary creates an expense with the instructor's name and amount. Staff can read it, change it, and create `SALARY` rows. The plan says staff must not see payroll.
- **Fix:** for STAFF, leave out category `SALARY` in the database query. Refuse create and update of `SALARY` with 403. For everyone, refuse edits to rows that have a `source_ref` (this also fixes M12).
- **Proof:** Run. Waiting: No.

### L11. A learner can open another person's file (WP1, WP2)

- **Where:** `learner/service/LearnerDocumentService.addDocument`, `shared/service/LocalPrivateFileStorageService`.
- **Effect:** the request takes any `filePath`, and the answer contains a download link for it. A learner saved another learner's file path on their own profile and read the file. The path has a random name, so it is hard to guess, but fleet and finance also send raw paths to the browser (F19).
- **Fix:** add a table `common.stored_file` (path, category, type, size, uploaded by, uploaded at, used by). Creating an upload link adds a row. Saving a document calls `FileStorageService.claimUpload(...)`, which checks that the file exists, has the right category, was uploaded by the same person or by staff, and is not already used. Every other answer must contain a signed link, never a path.
- **Proof:** Run. Waiting: No.

### S1. A learner sees other learners' messages (WP0)

- **Where:** `shared/repository/NotificationRepository`.
- **Effect:** if a message has no email saved on it, every LEARNER can read it, including other people's enrolment messages.
- **Fix:** a learner, parent or instructor sees only rows with their own email. The role-wide inbox is for staff and owner only.
- **Proof:** Run. Waiting: **Yes**, and it worked when tried.

### Q0. There are no automated tests in `driving-school` (all packages)

- **Effect:** the plans require 29 tests and none is written. Parallel agents cannot see when they break each other.
- **Fix:** WP0 adds the test base. Every package writes its own tests ([section 10](#10-tests)).

## 7.2 High

### Shared

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| S2 | `NotificationSenderJob` | No message is really sent. SMS, WhatsApp and email are only written to the log | Add an email sender with Spring Mail (Mailpit locally). Keep one interface per channel. If the phone channel has no provider and an email exists, send the email | Read | No | WP1 |
| S5 | `application.yml`, `LocalPrivateFileStorageService` | The default key for file links is a known text, so anyone could make a valid link to a file | Stop at startup if the key is missing or is the default, unless the profile is `dev`. Remove the hard-coded value from the class | Read | No | WP1 |
| S12 | `FileController.uploadSigned` | This public call loads the whole upload into memory **before** it checks the link or the size. A few very large uploads can stop the server | Check the link first, then `Content-Length`, then copy the stream to disk and stop after 10 MB | Read | No | WP1 |
| S13 | `LocalPrivateFileStorageService.storeByToken` | One upload link works many times for 15 minutes. A document can be replaced after staff checked it | Open the file with `CREATE_NEW` and answer 409 if it exists. Mark the `stored_file` row as uploaded | Run | No | WP1 |
| S16 | `NotificationService.enqueue` | It checks for a repeated key, then inserts. If two arrive together, the insert fails and the **whole business action** is undone | Use `INSERT ... ON CONFLICT (dedupe_key) DO NOTHING` | Read | No | WP1 |
| S17 | `SecurityConfig` | No request limit on the public calls: signing form, shared report, file links | Add a filter with a limit per IP address. Answer 429. Memory is enough for one server | Run (200 calls, no limit) | No | WP1 |

### Learner and licence

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| L28 | `EnrolmentService.create`, `activate` | The same learner can be enrolled twice in the same course. Both became active and **two bills** were made | Refuse a second open enrolment for the same learner and course. Add a unique index on `(learner_id, course_code)` where status is DRAFT, AWAITING_SIGNATURE or ACTIVE, except REFRESHER | Run | No | WP2 |
| L25 | `EnrolmentService.cancel` | After cancelling, the learner stays ACTIVE with the old course. The licence case and booked test stay open | On cancel: clear the current course and counters, close the licence case, cancel the booked test and release the car. If no other course is open, set DROPPED | Earlier | Partly (the event is not sent for unused drafts) | WP2 |
| L29 | `LicenceCaseService.update` | Staff can set any stage by hand. A new case jumped to PASSED. A licence issued in 2030 and expired in 2029 was accepted | Keep a list of allowed next stages and answer 409 for others. Refuse a future issue date and an expiry before the issue date | Run | No | WP2 |
| L14 | `RtoTestService.bookTest` | A test can be booked in the past, without documents, or when the case is already PASSED or CLOSED | Check: slot is in the future, documents are complete for the LL test, and the stage allows it | Earlier | Partly (two open tests are refused) | WP2 |
| L20 | `RtoTestService.recordResult` | A result can be saved before the test day | Refuse if `slot_at` is in the future | Earlier | No | WP2 |
| L23 | `LicenceCaseService` (government fee) | A double click makes two bills | Add a `requestKey` with a unique rule, as payments have | Earlier | No | WP2 |
| L24 | `EnrolmentService`, `LearnerService` | Nothing ever sets COMPLETED. A finished learner stays ACTIVE | Set the enrolment COMPLETED when no lessons are left and the licence case is finished or not needed. Set the learner COMPLETED when no enrolment is open | Read | No | WP2 |
| L31 | learner controllers | Endpoints that screens need are missing | Add `GET /enrolments`, `GET /enrolments/{id}`, `GET /licence-cases/{id}`, `GET /rto-tests` (filter by date and status), `GET /licence-cases/{id}/government-fees`, `POST /enquiries/{id}/reopen` | Read | No | WP2 |
| L17 | — | No staff dashboard, and no list of upcoming tests or tests without a car | Add `GET /staff/today`: follow-ups due, tests in 7 days, tests without a car, licences near expiry, documents to check | Read | No | WP2 |
| L41 | `EnquiryService.convert`, `LearnerService` | A learner without an email can never log in, and nobody is told | Show a warning flag `canLogin=false` in the learner detail and list. Ask for the email on convert | Read | No | WP2 |
| L37 | `SignFormRequest` | The signature image has no size limit on a public call | Add `@Size(max = 700000)` and check that it is a real PNG or JPEG | Read | No | WP2 |

### Fleet

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| F6 | `VehicleController` | An instructor gets 403 on the vehicle list, so cannot pick the car for a breakdown report | Add `GET /vehicles/options` for OWNER, STAFF and INSTRUCTOR with only id, code and registration number | Earlier | No | WP3 |
| F7 | `BreakdownService.reportBreakdown` | Reports at the same moment give 500. One was saved, three failed | Lock the vehicle row first, then look for an open breakdown | Run | Yes | WP0 |
| F15 | `FuelLogService` | Two fuel receipts at the same moment: one is refused | Lock the vehicle row first | Earlier | Yes | WP0 |
| F20 | `V3__fleet.sql` | The 18 first vehicles were added by SQL, so `VehicleSaved` was never sent. Training will not know them | When the app starts, publish `VehicleSaved` once for every vehicle. Training updates its copy, so repeats are safe | Read | No | WP3 |
| F22 | `ServiceRecordService.updateService` | If the request has no status, the service becomes DONE. Typing only the cost closes the job and frees the car | Keep the old status when none is sent | Read | No | WP3 |
| F23 | `ServiceRecordService.updateService` | A DONE or CANCELLED service can be opened again. The planned dates cannot be moved (this was F5) | Allow only PLANNED → IN_PROGRESS → DONE, or CANCELLED. Let staff change planned dates, and send the block again with the same `sourceRef` | Read | No | WP3 |
| F26 | `TrafficFineService.addFine` | If two trips match the time, it silently takes the latest. The plan says never guess | If more than one trip matches, save it as not matched and show all candidates. Refuse hand-typed trips that overlap | Read | No | WP3 |
| F1 | `VehicleService.retire` | Future lessons are not checked | Call `TrainingApi.hasFutureLessons(vehicleId)` and answer 409 if true | Read | No | WP3 |
| F3 | `FleetScheduler`, `V3` | The insurance check runs at 06:05 but the school opens at 06:00. A vehicle with no insurance paper is never blocked | Run it at 00:05 and once at startup. Treat "no insurance paper" as expired | Read | No | WP3 |

### Finance

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| M1 | `InvoiceService.createAndIssueInvoice` | The ₹10,500 bill has GST 1,601.70 and taxable 8,898.30. The plan requires 1,601.69 and 8,898.31. Tax is rounded on each line | Calculate the tax once on the total, then split it over the lines. The last line takes the rest | Run | No | WP4 |
| M2 | `GstCalculationService` | On that bill CGST is 800.86 and SGST 800.84 | Split the bill total once: 800.85 and 800.84. A one-paisa difference is normal for an odd amount | Run | No | WP4 |
| M3 | `InvoiceService.createForEnrolment` | A big discount gives a wrong bill. An agreed price of 2,500 was billed as 3,000 | Take the discount from the course part first and the rest from the licence part. The bill must always equal the agreed price | Earlier | No | WP4 |
| M4 | `InvoiceService.cancelInvoice` | A cancelled bill cannot be made again, because `source_ref` is unique. The learner ends with no bill | Add `POST /invoices/{id}/reissue`. New number, and `replaces_invoice_id` points to the old one. Make `source_ref` unique only for bills that are not cancelled | Earlier | No | WP4 |
| M24 | `PaymentService.refundPayment`, `FinanceEventListener.onEnrolmentCancelled` | After a cancelled course and a part refund, **the refunded money is due again**. The bill showed ₹5,000 due and its instalments stayed open, so reminders would go to someone who left | Add `POST /accounts/{learnerId}/settle` (OWNER): keep the used part, issue a credit note for the rest, cancel open instalments, set due to 0 and clear `needs_settlement` (M11). Send no fee reminders while it is set | Run (the due amount). Read (the reminders) | No | WP4 |
| M25 | `PaymentService.recordPayment`, `refundPayment` | If a `requestKey` is used again for **another** bill, the app answers 201 with the old receipt. The new payment is lost without a warning | If the key exists, compare bill, amount and type. If they differ, answer 409 | Run | No | WP4 |
| M26 | `RecordPaymentRequest.paidAt` | A payment dated in 2030 was accepted. It got a 2029-30 receipt number and a 2030 report row | Refuse a future time. Allow STAFF to go back 7 days at most, and OWNER any date | Run | No | WP4 |
| M6 | `PayrollService.generatePayroll` | A lesson saved after payday is never paid | Include every unpaid entry up to the end of the month, not only that month's entries | Earlier | No | WP4 |
| M7 | `PayrollService.payPayroll` | A lesson added after approval is marked as paid, but its money is not in the salary | Set `payroll_id` on the entries when the payroll is **approved**. On pay, touch only those | Earlier | No | WP4 |
| M8 | `LearnerAccountService.refreshBalancesAndPublish` | "Overdue" changes only when a bill or payment changes. A due date 10 days old still showed ₹0 | Recalculate overdue amounts in one SQL update every night at 00:10, or calculate them in the query | Earlier | No | WP4 |

### Events and contracts

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| E1 | `shared/event/LessonClosed` | No enrolment id and no learner email. With two courses, the lesson counters of one overwrite the other | Add `enrolmentId` and `learnerEmail`. The learner listener updates counters only if it is the current enrolment | Read | No | WP0, WP2 |
| E2 | `shared/event/EnrolmentActivated` | It does not carry preferred days and times, or "already has a licence" | Add `hasLearnerLicence`, `preferredDays`, `preferredTimeFrom`, `preferredTimeTo` | Read | No | WP0, WP2 |
| E5 | `RtoTestService.bookTest`, `EnquiryService.markLost` | They catch errors from `TrainingApi` inside the same transaction. The real module will mark that transaction as failed, so **the RTO test is lost** even though the error was caught | `reserveTestCar` must not throw when no car is free. It returns `held=false` and a reason. Add a test for it | Read | No | WP0, WP2, WP5 |
| S11 | `shared/api/TrainingApi` | No way to ask "does this vehicle have future lessons?" | Add `boolean hasFutureLessons(UUID vehicleId)`. The stub returns false | Read | No | WP0 |

### Setup

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| D1 | `docker-compose.yml` | It creates only `auth_db`. `driving_school` must be made by hand | Add an init script that creates both databases | Read | No | WP11 |
| D2 | `.env.example` | Both services read `DB_URL`. One shared `.env` connects the app to the wrong database | In Compose, give each service its own `DB_URL`. Use `AUTH_DB_URL` and `APP_DB_URL` in `.env` | Read | No | WP11 |
| D5 | repo root | No Dockerfiles. No one-command start | Add Dockerfiles, and all services with health checks in Compose | Read | No | WP11 |
| D12 | — | A new database shows only zeros. There are no demo learners, instructors, lessons or bills | Load demo data by calling the API, so all events run ([WP12](#wp12-demo-data-and-final-check)) | Run | No | WP12 |
| AR1 | `driving-school/pom.xml` | Spring Boot 3.4.5 is old. Free support for 3.4 [ended on 31 December 2025](https://www.herodevs.com/blog-posts/spring-boot-versions-eol-dates-and-latest-releases-april-2026) with 3.4.13 as the last free version | Now: move to 3.4.13. After the demo: move to the 4.x line that `auth-service` uses. Check the [official support list](https://github.com/spring-projects/spring-boot/wiki/Supported-Versions) first | Read | No | WP0 |

## 7.3 Medium

### Shared

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| S3 | `NotificationSenderJob` | An urgent message waits up to 60 seconds | After commit, send URGENT messages at once and push them to open screens | Read | No | WP1 |
| S4 | `NotificationController.stream` | The browser's `EventSource` cannot send the login header. It also works for one server only | Demo: the screen asks for new messages every 20 seconds. Later: read the stream with `fetch`, and use Redis for more servers | Read | No | WP7 |
| S6 | `LocalPrivateFileStorageService` | The real content of a file is not checked. Plain text was accepted as a PDF | Check the first bytes for JPG, PNG and PDF | Run | No | WP1 |
| S7 | `GlobalExceptionHandler` | A wrong URL or method gives 500, not 404 or 405 | Handle `NoResourceFoundException` and `HttpRequestMethodNotSupportedException` | Run | Yes | WP0 |
| S8 | `GlobalExceptionHandler`, list controllers | A wrong sort field gives 500 | Keep a list of allowed sort fields per screen. Answer 400 for others | Run | No | WP1 |
| S9 | `application.yml` | Page size has no limit of 100 in learner and finance lists | `spring.data.web.pageable.max-page-size: 100` | Earlier. The fix: Run | Yes | WP0 |
| S10 | `SettingService.update` | Setting values are not checked. `open_time = banana` was accepted. Later, unrelated users get errors | Keep a type and range per key: time, number, percent, yes/no, or a fixed list. Answer 400 | Run | No | WP1 |
| S14 | `storeByToken` | It accepts a file type different from the one in the link. A PNG was saved over a PDF link | The type must equal the type in the link | Run | No | WP1 |
| S15 | `NotificationSenderJob` | A whole batch is sent inside one database transaction. Two servers would send twice. Failed messages are tried again with no pause | Claim rows with `FOR UPDATE SKIP LOCKED`, send outside the transaction, add `next_attempt_at` with growing waits | Read | No | WP1 |

### Learner and licence

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| L1 | `EnquiryController` | There is no "cancel trial". It happens only when the enquiry is marked lost | Add `POST /enquiries/{id}/trial/cancel` | Read | No | WP2 |
| L2 | `EnquiryService.convert` | "Already has a learner's licence" and preferred days and times are lost | Save them on the learner (V8) and send them in `EnrolmentActivated` | Read | No | WP2 |
| L3 | `UpdateLearnerRequest` | A wrong date of birth cannot be corrected | Add it for OWNER and STAFF. Check the minimum age again | Read | No | WP2 |
| L4 | `learner.course` | A scooter refresher is refused | Set the refresher course to ANY | Earlier | Yes (V6) | WP0 |
| L5 | `EnrolmentService.sendForm` | The message to the learner does not contain the link | Put the link in the message | Earlier | Yes | WP0 |
| L6 | — | There is no page to open the link and sign | Page `/enrolment-forms/:token` in the frontend. The waiting code sends this exact path | Read | No | WP10 |
| L7 | `EnrolmentService` | The school name is empty on the form | Use a default name when the setting is empty | Earlier | Yes | WP0 |
| L9 | `EnrolmentService.activate` | With a second course, the licence case stays linked to the old one | Link it to the new enrolment | Read | Yes | WP0 |
| L10 | `LearnerDocumentService` | The missing-documents list is empty at the start, and the learner photo is never set | Fill both | Read | Yes | WP0 |
| L12 | `LicenceCaseService` | A new learner's licence after expiry does not open the case again | Open it again and restart its reminders | Read | Yes | WP0 |
| L13 | `LicenceReminderJob` | Expiry reminders (60, 30, 15, 7, 1 days) go out only on the exact day. If the app is down that day, one is lost | Send the latest step that is due and not yet sent. The unique key already stops repeats | Read | No | WP2 |
| L15 | `RtoTestService.bookTest` | Two open driving tests are allowed | Refuse the second | Earlier | Yes | WP0 |
| L16 | `RtoTestService` | The test-day car is never held | Works once Training implements `reserveTestCar` | Earlier | No | WP5 |
| L18 | `RtoTestService.recordResult` | After a failed test, "extra lessons" is only text. The suggested new date is not saved | Save `suggested_retest_on`. Add a link to book extra lessons | Earlier | No | WP2 |
| L19 | `RtoTestService.recordResult` | The same result can be saved twice and counts twice in the pass rate | Refuse if the test is not BOOKED | Earlier | Yes | WP0 |
| L21 | `RtoTestService` | A cancelled or moved test counts as an attempt | Do not count them | Read | Yes | WP0 |
| L22 | `ReviewService` | Accepting the next-course offer does nothing | Create an enquiry for that course and tell staff | Read | No | WP2 |
| L26 | `MyLearnerResponse` | The learner sees the staff's private note on a test | Use a separate DTO | Read | Yes | WP0 |
| L27 | `ChildSummaryResponse` | A parent sees no lesson progress and no test date | Add the test date here. Progress comes from Training | Earlier | No | WP2, WP6 |
| L30 | `EnrolmentService.signForm` | The public signing call returns the full enrolment: internal ids, phone, prices and a link to the PDF | Return only the enrolment number, name, course and signed time | Run | No | WP2 |
| L32 | `LicenceReminderJob` | The whole job is one transaction. One bad row stops all reminders | One small transaction per licence case. Log the failed ones | Read | No | WP2 |
| L33 | `LicenceReminderJob` | When a learner's licence runs out, nobody is told | Send a message to the learner and to staff | Read | No | WP2 |
| L34 | `EnquiryService.convert` | The person who called is saved as the parent, even if they are a friend or a spouse | Do this only when the relation is father, mother or guardian | Read | No | WP2 |
| L35 | `EnquiryService.update`, `LearnerService.update` | `PATCH` needs every field. A missing field is cleared | Change only the fields that were sent | Read | No | WP2 |
| L39 | `RtoTestService.recordResult` | Passing the LL test does not move the stage | Ask for the LL number and date, then set LL_ISSUED | Read | No | WP2 |

### Fleet

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| F2 | `FleetScheduler` | The same service reminder is sent every day | Send once per due date | Read | Yes | WP0 |
| F4 | `VehicleDocumentService` | Correcting an insurance date does not block or free the vehicle | Check again after every edit | Read | Yes | WP0 |
| F8 | `BreakdownService` | The reporter's name and phone are typed by hand | Take the name and email from the login. For an instructor, take the phone from Training. Keep typed values only for STAFF | Read | No | WP3 |
| F9 | `FleetScheduler` (19:00 job) | A breakdown reported between 19:00 and 20:00 is not blocked for the next morning | If it is reported after 19:00, block until the next day's closing time at once | Read | No | WP3 |
| F10 | `BreakdownService.resolve` | The resolve note is only in the log | Save it in a new column `resolve_note` | Read | No | WP3 |
| F11 | `TrainingEventListener.onLessonClosed` | Usage ends when the button was pressed, not when the lesson ended. A fine can match the wrong lesson | Use `toAt` | Read | Yes | WP0 |
| F13 | `TrafficFineMapper` | A suggested driver is not shown to staff | Show it as a suggestion | Read | Yes | WP0 |
| F12 | `TrafficFineService` | A fine can never be traced to an instructor or learner, because no lesson exists. It works only with a trip typed by hand | Works once Training sends `LessonStarted` and `LessonClosed` | Earlier | No | WP5 |
| F14 | `TrafficFineService` | A fine that was not matched is never checked again. A trip that is still open never matches | Add `POST /fines/{id}/retrace`, and trace again when a trip is added. Treat an open trip as "until now" | Read | No | WP3 |
| F16 | `FleetCostService` | Moving a cost to another month, or entering one repair in two places, gives wrong totals | One method that removes the old line and adds the new one | Read | Yes | WP0 |
| F17 | fleet controllers | Fines cannot be edited or deleted. Papers and services cannot be deleted. A repair cost cannot be corrected | Add them for OWNER and STAFF. Each one publishes `VehicleCostRecorded` with the new amount, or 0 | Read | No | WP3 |
| F18 | `FuelLogService` | A fuel receipt entered a day late is refused, because its km is lower | Accept it if a later receipt has a higher reading | Earlier | Yes | WP0 |
| F19 | fleet DTOs | Raw file paths go to the browser | Return signed links, as the learner module does | Read | No | WP3 |
| F21 | `V3` first papers | They have a cost but no matching expense | Remove the cost on untouched rows | Read | Yes (V6) | WP0 |
| F24 | `VehicleService.computeActiveBlockReasons`, list | A planned service is not counted as a block. A vehicle with expired insurance shows as AVAILABLE in the list | Add both checks. Return `blockedReason` in the list row | Read | Partly (dashboard count only) | WP3 |
| F27 | `FuelLogService.updateFuel` | After correcting one receipt, "km since last" on the next receipt is wrong | Recalculate the next receipt too | Read | No | WP3 |
| F29 | `FleetScheduler` | Paper reminders go out only on the exact day | Same fix as L13 | Read | No | WP3 |

### Finance

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| M9 | `DueReminderService` | Fee reminders go out only on the exact day | Same fix as L13 | Read | No | WP4 |
| M10 | `DueReminderService.scheduleTestDueReminder` | "Fee still due before the test" exists, but nothing calls it | The waiting code does this in the learner module, which knows the test date. Then delete the unused finance method | Read | Yes | WP0, WP4 |
| M11 | `LearnerAccountService` | `needs_settlement` can never be cleared | Part of the fix for M24 | Read | No | WP4 |
| M12 | `ExpenseService.updateExpense` | Staff can edit an expense that came from fleet. Then fleet and finance show different amounts | Refuse it with 409 and say "correct it in Fleet" | Earlier | No | WP4 |
| M13 | `FinanceEventListener.onLessonClosed` | Bills for extra lessons, late cancels and no-shows are ready, but no lesson exists | Needs Training. Write a test with a sample event | Read | No | WP4, WP5 |
| M14 | `PayrollService` | Payroll is always empty, because no lesson exists | Needs Training | Earlier | No | WP5 |
| M15 | `finance.invoice.learner_id` | The trial fee is never used. A bill needs a learner, but a trial is for an enquiry | Decision 3 in [section 12](#12-decisions-needed). Default: the trial stays free | Read | No | WP4 |
| M16 | `InvoiceService`, `InvoiceLineRepository` | Refresher joins are not counted as enrolments in "income by course" | Count REFRESHER lines too, in both places | Read | No | WP4 |
| M17 | `ExpenseService` | An expense typed with a vehicle id but no code is left out of cost by vehicle | Require the code when an id is given, or group by id | Read | No | WP4 |
| M18 | `PayrollController` | `month=2026-12` gives 400. Fleet accepts it | Accept `YYYY-MM` (`YearMonth`) | Run | No | WP4 |
| M19 | `ReportShareService` | A shared link opens raw data, not a page. There is no list of links, so an old one is hard to stop | Add `GET /report-shares`. Make a public page in the frontend | Read | No | WP4, WP10 |
| M20 | `ReportService` | The payroll and dues reports show totals only, even to the owner | Show names in the owner's report. Keep names out of shared links | Read | No | WP4 |
| M21 | `PaymentService.recordPayment` | The same payment sent twice at once: saved once, but the others get 409, not the receipt | Lock the bill first, then look for the key again | Run (one 201, five 409) | No | WP4 |
| M22 | `FinanceException` | A finance error during enrolment shows a general 500 | Use the shared exception types | Read | Yes | WP0 |
| M23 | `LearnerAccountService.updateContactCopies` | A removed learner or parent email stays in finance. The old email keeps access to the account. If a new learner uses that email, "my account" can fail | Copy empty values too. Add a unique index on `lower(learner_email)` | Earlier (parent). Read (learner) | No | WP4 |
| M27 | `InvoiceService.createForExtraLesson`, `createForGovernmentFee` | The bill date is the lesson or payment date, so numbers and dates are out of order, and a bill can fall in a closed month | Bill date = today. Show the lesson date in the line text | Read | No | WP4 |
| M28 | `CommonIntegrationService` | Finance reads and writes the shared tables with its own SQL | Use `SettingService` and `NotificationService` | Read | No | WP4 |
| M33 | `FinanceEventListener.onLessonClosed` | If one lesson event comes twice, pay and bill are made once, but the daily lesson count goes up twice | Save the lesson id once, and count only when it is new | Read | No | WP4 |

### Database

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| DB1 | `application.yml` | `out-of-order: true` is on because V4 comes late | Keep it until all packages are merged. Then turn it off before any real use | Read | No | WP12 |
| DB2 | `V3__fleet.sql` | Demo vehicles are inside a normal migration, so a real school would get them too | Never edit V3. Put all new demo data outside migrations (WP12). A real school retires these rows | Read | No | WP12 |
| DB3 | all migrations | The no-double-booking rule needs the `btree_gist` extension, and no migration adds it | `CREATE EXTENSION IF NOT EXISTS btree_gist;` in V4. The database user needs the right to do so | Run | No | WP5 |
| DB4 | `V5__finance.sql` | No column links a new bill to the cancelled one | `replaces_invoice_id` in V10, with M4 | Read | No | WP4 |
| DB5 | `V2__learner.sql` | The search index is on `full_name`, but the query uses `lower(full_name)`, so the index is not used | Add trigram indexes on `lower(full_name)` and `phone` in V8 | Read | No | WP2 |
| DB6 | `V2__learner.sql` | The database does not stop two open enrolments or two open driving tests | Add unique partial indexes in V8. Check old data first | Read | No | WP2 |

### Architecture and setup

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| AR2 | whole app | The module rules are only on paper. Nothing stops one module from using another's classes | Add an ArchUnit test: a module may use only `shared` and its own package | Read | No | WP0 |
| AR3 | jobs, live push, file folder, rate limit | The app is safe on **one** server only | Keep one server for the demo and say so. For two servers: job locks, Redis, object storage | Read | No | later |
| AR4 | all listeners | One failing listener undoes the whole action. For example, a finance error stops an enrolment | This is the plan's choice. Keep it, but show the real reason (M22) and test it | Read | Partly | WP4 |
| E3 | `VehicleSaved` | It does not say if a vehicle can be booked | Training decides: dual control for cars, not retired. Scooters do not need dual control | Read | No | WP5 |
| E4 | Training start | Learners who enrolled before Training exists have no lesson package | Start the demo from an empty database. For old data, add an OWNER action that creates missing packages | Read | No | WP5 |
| D3 | `.env.example` | None of the app's own settings are listed. It still mentions an old "order-service" | Rewrite it from section 5.4 | Read | No | WP11 |
| D6 | this server | Ports 8081 and 8082 are used by other projects | Make every port a variable in Compose | Run | No | WP11 |
| D7 | `SecurityConfig` | Only one web address may call the API. A phone on Tailscale is refused | Read a comma-separated list from `ALLOWED_ORIGINS` | Read | No | WP1 |
| D9 | `driving-school/README.md`, module READMEs | They say the code was never compiled and show old event contracts | Each package corrects its own module README. WP11 corrects `driving-school/README.md` | Read | No | WP11 |
| D11 | `docker-compose.yml` | The database port 5432 is fixed, and it is taken here | `${DB_PORT:-5432}:5432` | Run | No | WP11 |
| D13 | — | Nothing builds and tests the code automatically | Add one script, `scripts/check.sh`, that builds, tests and lints both apps. Every package runs it | Read | No | WP11 |

## 7.4 Low

| ID | Where | Problem | Exact fix | Proof | Waiting | WP |
|---|---|---|---|---|---|---|
| S18 | `SecurityConfig` | API docs are open to everyone | Turn them off with a setting outside development | Run | No | WP1 |
| S19 | `FoundationSampleController` | Sample endpoint `/samples/validate` is left over | Delete it. Keep `/health/me` | Read | No | WP1 |
| S20 | `SettingService` | Settings are read from the database on every call | Cache in memory, clear on update | Read | No | WP1 |
| S21 | `GlobalExceptionHandler` | Internal Java messages can reach the user | Use a fixed message, log the detail | Read | No | WP1 |
| S22 | whole app | Workspace rules ask for Redis, and it is not used | Decision 7. Not needed for one server | Read | No | later |
| S23 | `FleetTimeUtils`, `FleetBaseEntity`, `BaseFinanceEntity` | They repeat shared classes | Use `BusinessTime` and `BaseEntity` | Read | No | WP3, WP4 |
| S24 | `NotificationRepository` | The list is ordered twice | Remove one | Read | No | WP1 |
| L8 | `EnrolmentFormPublicController` | The saved IP address is the proxy's address | `server.forward-headers-strategy: framework`, only behind a trusted proxy | Read | No | WP1 |
| L36 | `ReviewService` | A review can be changed at any time | Allow one submit, or edits for 24 hours | Read | No | WP2 |
| L38 | `SearchController`, list searches | Typing `%` returns everyone, because it is not escaped | Escape `%`, `_` and `\` | Run | No | WP2, WP3, WP4 |
| L40 | `EnrolmentService.signForm` | Files are written before the database save. If the save fails, files stay behind | Delete the file on rollback | Read | No | WP2 |
| F25 | `BreakdownService`, `TrafficFineService` lists | Extra queries for each row | Read one table | Read | Yes | WP0 |
| F28 | `FleetScheduler` | Two papers of type OTHER on one vehicle share a reminder key | Put the paper id in the key | Read | No | WP3 |
| F30 | `BreakdownService` | The lesson id in a report is not checked | Check it with Training, or ignore it | Read | No | WP3 |
| M29 | `DueReminderService` | One query for each instalment, and all rows are loaded at once | Join in one query and read in pages | Read | No | WP4 |
| M30 | `InvoiceService.createForEnrolment` | With a 100% discount, a ₹0 bill stays "ISSUED" | Mark it PAID at once | Read | No | WP4 |
| M31 | `DueReminderService` | If a test moves, the old fee reminder is still sent | Solved when M10's unused method is deleted | Read | No | WP4 |
| M32 | `ReportService.buildGstReport` | CGST and SGST are half of the total, so they can differ from the bills by paise | Save CGST and SGST on each line and add them up | Read | No | WP4 |
| M34 | `SummaryReconciliationService` | The nightly check corrects money only, not lessons or enquiries, and only 35 days back | Write it in the module README. Add an OWNER action for a longer period | Read | No | WP4 |
| AR5 | repo root | The workspace rule asks for `backend/` and `frontend/`. Here the backend has two folders | Keep the names. Moving them now would break every branch | Read | No | — |
| AR6 | controllers | The workspace rule asks for separate admin and user controllers | New controllers follow it. Do not rewrite the old ones | Read | No | WP5, WP6 |
| AR7 | courses, settings, documents, payroll lists | They are not paged | Leave them. They are short, fixed lists | Read | No | — |
| D4 | `keys/` | The login keys are not in the repo (correct), so a new machine cannot start until they are made | Add `scripts/make-keys.sh` and mention it in the run steps | Read | No | WP11 |
| D8 | `pom.xml` | Flyway warns that PostgreSQL 18 is newer than it was tested with | It works. Update it together with Spring Boot | Earlier | No | WP0 |
| D10 | this server | A leftover container `fgtest-pg` (port 55432) is running | Ask its owner, then remove it | Run | No | WP11 |

---

# 8. Training module plan

This is the largest missing part. Two agents build it: **WP5 (timetable)** and **WP6 (progress)**.

## 8.1 What it must do

| Need | IDs |
|---|---|
| Instructors with shifts, leave and hourly pay (pay is for OWNER only) | T1 to T6 |
| A copy of vehicles that can be booked, with their blocked times | T7 |
| Free slots, booking, moving, cancelling, no double booking | T8 to T18 |
| Lesson package that counts down, late cancel, no-show, extra lessons, trial | T19 to T25 |
| Sick instructor, broken car, lesson start and close, test-day car | T26 to T29 |
| Lesson notes, skills, theory, simulator, mock tests, "who is ready" | T30 to T34 |

## 8.2 Package layout

```
com.firstgear.training/
├── api/          LessonQuery + a stub (made and frozen by WP0)
├── schedule/     WP5: controller, dto, entity, mapper, repository, service, listener, job
└── progress/     WP6: controller, dto, entity, mapper, repository, service, listener, job
```

`LessonQuery` is the only door between the two parts, so WP5 and WP6 can work at the same time:

```java
public interface LessonQuery {
    Optional<LessonRef> findLesson(UUID lessonId);
    Optional<InstructorRef> currentInstructor();                       // from the login email
    Optional<PackageRef> findActivePackage(UUID learnerId, String vehicleType);

    record LessonRef(UUID id, UUID learnerId, UUID instructorId, String instructorName,
                     String vehicleType, String status, Instant fromAt, Instant toAt) {}
    record InstructorRef(UUID id, String name, String email) {}
    record PackageRef(UUID id, UUID enrolmentId, UUID learnerId, String learnerName, String learnerEmail,
                      String parentEmail, boolean parentCanView, String vehicleType,
                      boolean includesTheory, boolean includesRoadSigns, int simulatorSessions) {}
}
```

## 8.3 Tables

Every table also has `id`, `created_at`, `updated_at`, `created_by_email`, `version`.

**`V4__training.sql` (WP5)**

| Table | Main columns |
|---|---|
| `instructor` | name, phone, email (unique, ignoring case), gender, can_teach_car, can_teach_scooter, active |
| `instructor_rate` | instructor_id, hourly_rate, from_date. A new rate from next month must not change old lessons |
| `instructor_shift` | instructor_id, day_of_week, from_time, to_time |
| `instructor_leave` | instructor_id, from_at, to_at, type (LEAVE, SICK, OTHER), note, cancelled_at |
| `bookable_vehicle` | vehicle_id (unique), code, registration_no, vehicle_type, transmission, dual_control, status, bookable, saved_at (older events are ignored) |
| `vehicle_block` | vehicle_id, source_ref, reason, from_at, until_at (empty = no end). Unique on vehicle_id + source_ref |
| `lesson_package` | enrolment_id (unique), learner copies (name, phone, email, parent email, parent may view), course code and name, vehicle_type, lessons_total, lessons_used, lesson_minutes, simulator_sessions, includes_theory, includes_road_signs, includes_test_car, extra_lesson_price, pick-up address, wants_woman_instructor, preferred days and times, ll_number, ll_expires_on, has_learner_licence, usual_instructor_id, usual_vehicle_id, status |
| `lesson` | lesson_no, kind, status, package_id, enquiry_id, rto_test_id, copies of learner, instructor and vehicle names, from_at, to_at, busy_from_at, busy_to_at, pick-up address, start_km, end_km, charge_amount, hourly_rate (snapshot when closed), cancel_reason, attention_reason |
| `lesson_change_log` | lesson_id, action, old value, new value, reason, by |

**`V11__training_progress.sql` (WP6)**

| Table | Main columns |
|---|---|
| `skill` | code, name, vehicle_type, sort order, active. First rows: clutch control, brake, steering, gear change, hill start, reverse, parking, traffic, U-turn; for scooters: balance, brake, slow riding, turning, traffic |
| `lesson_note` | lesson_id (unique), learner_id, instructor name, what was done, what to do next, `staff_note` (never shown to learner or parent) |
| `lesson_skill` | lesson_note_id, skill_code, rating 1 to 4 |
| `learner_skill` | learner_id, vehicle_type, skill_code, latest rating, times practised, last practised on |
| `class_session` | type (THEORY, ROAD_SIGNS, SIMULATOR), starts_at, ends_at, capacity, teacher, status |
| `class_booking` | session_id, learner_id, learner name, status (BOOKED, ATTENDED, MISSED, CANCELLED). Unique on session + learner |
| `question`, `question_option` | text, picture path, vehicle_type, topic, correct option, active |
| `mock_test`, `mock_answer` | learner_id, vehicle_type, started_at, submitted_at, score percent, passed; the questions and answers as they were on that day |
| `readiness` | learner_id + vehicle_type (unique), mock_ready, last score, good attempts |

## 8.4 No double booking: the database decides

Java checks are not enough when two people click together. Put this in V4. It was tried on PostgreSQL 18: back-to-back lessons are allowed, clashes are refused for the instructor, the vehicle and the learner.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE training.lesson (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    created_by_email text,
    version          bigint      NOT NULL DEFAULT 0,
    lesson_no        text        NOT NULL UNIQUE,
    kind             text        NOT NULL CHECK (kind IN ('PACKAGE','EXTRA','TRIAL','TEST_DAY')),
    status           text        NOT NULL CHECK (status IN ('BOOKED','NEEDS_REASSIGNMENT','IN_PROGRESS',
                                                            'COMPLETED','CANCELLED','LATE_CANCELLED','NO_SHOW')),
    learner_id       uuid,
    instructor_id    uuid,
    vehicle_id       uuid,
    from_at          timestamptz NOT NULL,
    to_at            timestamptz NOT NULL,
    busy_from_at     timestamptz NOT NULL,   -- from_at minus pick-up travel time
    busy_to_at       timestamptz NOT NULL,   -- to_at plus drop travel time
    -- ... the other columns from 8.3 ...
    CONSTRAINT chk_lesson_time CHECK (to_at > from_at AND busy_from_at <= from_at AND busy_to_at >= to_at),
    CONSTRAINT chk_lesson_vehicle CHECK (status NOT IN ('BOOKED','IN_PROGRESS','COMPLETED') OR vehicle_id IS NOT NULL),
    CONSTRAINT ex_lesson_instructor EXCLUDE USING gist
        (instructor_id WITH =, tstzrange(busy_from_at, busy_to_at, '[)') WITH &&)
        WHERE (status IN ('BOOKED','NEEDS_REASSIGNMENT','IN_PROGRESS','COMPLETED')),
    CONSTRAINT ex_lesson_vehicle EXCLUDE USING gist
        (vehicle_id WITH =, tstzrange(busy_from_at, busy_to_at, '[)') WITH &&)
        WHERE (status IN ('BOOKED','NEEDS_REASSIGNMENT','IN_PROGRESS','COMPLETED')),
    CONSTRAINT ex_lesson_learner EXCLUDE USING gist
        (learner_id WITH =, tstzrange(from_at, to_at, '[)') WITH &&)
        WHERE (status IN ('BOOKED','NEEDS_REASSIGNMENT','IN_PROGRESS','COMPLETED'))
);
```

**Three traps**

1. **After a clash, the transaction is dead.** PostgreSQL refuses every later query in it. So the service that catches the clash must be *outside* the transaction, and must look for other free slots in a **new** one. Then it answers 409 `SLOT_TAKEN` with `alternativeSlots`. `ErrorResponse` already has that field.
2. **The rule does not know shifts, leave or vehicle blocks.** When booking, lock the instructor row and the vehicle row with `FOR SHARE`, then check them. When adding leave or a block, lock the same row with `FOR UPDATE`. Always lock the instructor first, then the vehicle.
3. **A lesson that lost its car or instructor** gets status `NEEDS_REASSIGNMENT` with that id empty. An empty id never clashes, so the learner keeps the time.

## 8.5 Lesson life

```
BOOKED --start--> IN_PROGRESS --close--> COMPLETED
  |  \--no-show--> NO_SHOW
  |  \--cancel--> CANCELLED (3 hours or more before) or LATE_CANCELLED (less than 3 hours)
  \--car or instructor lost--> NEEDS_REASSIGNMENT --moved--> BOOKED
```

| Case | Counts from the package | `LessonClosed` sent | Extra charge |
|---|---|---|---|
| COMPLETED, kind PACKAGE | Yes | `outcome=COMPLETED`, real minutes | No |
| COMPLETED, kind EXTRA | No | `outcome=COMPLETED`, real minutes | `extra_lesson_price` |
| COMPLETED, kind TRIAL | No | `outcome=COMPLETED`, real minutes, no learner id | No (decision 3) |
| LATE_CANCELLED or NO_SHOW, kind PACKAGE | Yes | that outcome, `minutes=0` | No |
| LATE_CANCELLED or NO_SHOW, kind EXTRA | No | that outcome, `minutes=0` | `extra_lesson_price` |
| CANCELLED in time, or cancelled by the school | No | Not sent | No |
| TEST_DAY | No | `purpose=TEST_DAY`, real minutes | No |

**Use exactly these words.** The listeners already look for them: outcomes `COMPLETED`, `LATE_CANCELLED`, `NO_SHOW`; purpose `TEST_DAY`; trial status `COMPLETED` or `CANCELLED`. **`minutes` decides the pay:** finance pays the instructor whenever minutes are above 0.

## 8.6 Business rules

**Free slots (T8, T11, T14, T15)**
1. Work inside `open_time` to `close_time`, in steps of `slot_step_minutes`.
2. The length comes from the package: 45 minutes car, 30 scooter, 60 refresher.
3. An instructor is free if active, able to teach that vehicle type, on shift, not on leave, and not busy.
4. If "woman instructor" is set, only women are shown. Staff may override it with a reason.
5. A vehicle is free if bookable, the right type, not blocked and not busy.
6. With home pick-up, add `pickup_buffer_before_min` and `pickup_buffer_after_min` to the busy time.
7. Show the usual instructor and usual car first.
8. Read all lessons, leave and blocks of the period in **one query each**, then calculate in memory. Allow 7 days at most.

**Booking (T9, T10, T12, T16, T19 to T23)**
1. A learner books only for themselves. Staff can book for anyone.
2. Lock the package row. Lessons left = total − used − already booked. If 0 are left, answer 409 `EXTRA_CHARGE_REQUIRED` with the price. The caller sends the request again with `acceptExtraCharge=true`.
3. Learner's licence check (`ll_check_mode`): OFF = no check, WARN = book and show a warning, BLOCK = refuse. A licence that ends before the lesson counts as missing.
4. No booking in the past.
5. Moving a lesson = change the time in the same row, with `version`. The 3-hour rule is the same as for cancelling.
6. **Exactly** 3 hours before is still in time. Staff can waive a late cancel with a reason; it is written to the change log.

**On the day (T26 to T29)**
1. An instructor starts and closes only their own lessons. `end_km` must not be lower than `start_km`.
2. Closing locks the lesson and the package, saves the hourly rate of that date, and sends **one** `LessonClosed`. A second close answers 409.
3. **Sick instructor:** save the leave, find that instructor's booked lessons, move each to another free instructor, tell the learner.
4. **Vehicle blocked** (`VehicleUnavailable`): in the same transaction, save the block and mark the lessons `NEEDS_REASSIGNMENT`. **After commit**, move each lesson in its own small transaction, then send `LessonsReassigned` with the counts. This way one clash can never undo a breakdown report.
5. `sourceRef` starts with `BREAKDOWN:`, `SERVICE:` or `INSURANCE:`. Send `LessonsReassigned` only for `BREAKDOWN:`. The rest of the text is the breakdown id. The same `sourceRef` again means "change the end time".
6. `VehicleAvailableAgain` removes only the block with that `sourceRef`. The vehicle is free only when no block is left.
7. Lessons that could not be moved stay on the staff screen "needs attention", with an URGENT message.
8. **Test-day car** (`reserveTestCar`): make a `TEST_DAY` lesson for the learner's usual car. If it is busy, try another car of the same type. If none is free, return `held=false` and a reason. **Never throw.**

**Progress (T30 to T34)**
1. Only the lesson's instructor writes the note, within 48 hours. After that, only staff.
2. Any instructor can read a learner's progress. The learner sees their own. A parent sees it only if allowed. `staff_note` goes only to staff and instructors.
3. Simulator bookings cannot be more than the package allows.
4. A mock test has `mock_question_count` random questions. The right answers are never sent before the test is submitted. Pass = `mock_pass_percent`.
5. Ready = the last `mock_ready_attempts` tests all have `mock_ready_percent` or more. When the result changes, send `MockReadinessChanged`.

## 8.7 Endpoints

All start with `/api/v1`. "Own" means only that person's records.

| Endpoint | Who | WP |
|---|---|---|
| `GET /instructors`, `GET /instructors/{id}`, `POST`, `PATCH` | OWNER, STAFF | WP5 |
| `PUT /instructors/{id}/rate`, `GET /instructors/{id}/rates` | OWNER only | WP5 |
| `PUT /instructors/{id}/shifts` | OWNER, STAFF | WP5 |
| `POST /instructors/{id}/leave`, `DELETE /leave/{id}` | OWNER, STAFF | WP5 |
| `GET /slots?learnerId=&vehicleType=&from=&to=` | OWNER, STAFF, LEARNER (own) | WP5 |
| `GET /timetable?date=` | OWNER, STAFF | WP5 |
| `GET /lessons` (filters: date, status, learner, instructor, vehicle) | OWNER, STAFF | WP5 |
| `GET /lessons/needs-attention` | OWNER, STAFF | WP5 |
| `POST /lessons`, `POST /lessons/{id}/move`, `POST /lessons/{id}/cancel` | OWNER, STAFF, LEARNER (own) | WP5 |
| `POST /lessons/{id}/reassign` | OWNER, STAFF | WP5 |
| `POST /lessons/{id}/start`, `/close`, `/no-show` | INSTRUCTOR (own), STAFF | WP5 |
| `GET /me/lessons`, `GET /me/package` | LEARNER | WP5 |
| `GET /me/timetable?date=` | INSTRUCTOR | WP5 |
| `GET /me/children/{learnerId}/lessons` | PARENT (allowed) | WP5 |
| `GET /skills`, `POST`, `PATCH` | read: all, write: OWNER | WP6 |
| `PUT /lessons/{id}/note`, `GET /lessons/{id}/note` | INSTRUCTOR (own), STAFF | WP6 |
| `GET /learners/{id}/progress` | OWNER, STAFF, INSTRUCTOR | WP6 |
| `GET /me/progress`, `GET /me/children/{learnerId}/progress` | LEARNER, PARENT (allowed) | WP6 |
| `GET /classes`, `POST /classes`, `POST /classes/{id}/bookings`, `POST /classes/{id}/attendance` | staff write, learner books own place | WP6 |
| `GET /questions`, `POST`, `PATCH` | OWNER, STAFF | WP6 |
| `POST /me/mock-tests`, `POST /me/mock-tests/{id}/submit`, `GET /me/mock-tests` | LEARNER | WP6 |
| `GET /mock-readiness` | OWNER, STAFF, INSTRUCTOR | WP6 |

If a login has role INSTRUCTOR, LEARNER or PARENT but its email matches no record, answer 403 (T2).

## 8.8 Events and direct calls

| Listens to | Does |
|---|---|
| `EnrolmentActivated` | Creates the package. A repeat does nothing |
| `EnrolmentCancelled` | Cancels future lessons without charge, closes the package |
| `LearnerContactChanged`, `LearnerLicenceChanged` | Updates the copies on the package and on **future** lessons only |
| `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain` | Updates vehicles and blocks |

| Sends | When |
|---|---|
| `LessonStarted`, `LessonClosed` | Start; completed, late cancel or no-show |
| `TrialUpdated` | Trial booked, moved, done or cancelled |
| `LessonsReassigned` | After lessons were moved because of a breakdown |
| `MockReadinessChanged` | Readiness changes (WP6) |

`TrainingApi` gets a real implementation in WP5: `bookTrial`, `cancelTrial`, `reserveTestCar`, `releaseTestCar`, `hasFutureLessons`. The stub is marked `@Fallback`, so Spring picks the real one by itself.

## 8.9 Jobs

| When (IST) | Job |
|---|---|
| Every hour from 08:00 to 20:00 | Day-before reminder for tomorrow's lessons not reminded yet. Key: `LESSON_REMINDER:{lessonId}:{fromAt}`, so a moved lesson gets a new one |
| Every 15 minutes | Tell staff about lessons whose time is over but were not closed |
| 01:00 | Close finished packages |

## 8.10 Build order inside the module

1. **Step 1:** V4, instructors, rates, shifts, leave, vehicle copy, package from `EnrolmentActivated`.
2. **Step 2:** free slots, book, move, cancel, clash answer with other slots.
3. **Step 3:** start and close. **This one step brings payroll, extra bills, usage log and fine tracing to life.**
4. **Step 4:** sick instructor, blocked vehicle, test-day car, trial.
5. **Step 5 (WP6, at the same time):** V11, skills and notes, then classes, then mock tests.

If time is short, steps 1 to 3 plus lesson notes are enough for the main demo.

---

# 9. Frontend plan

## 9.1 Rules

- New folder `frontend/`. React + Vite, **plain JavaScript only** (`.js`, `.jsx`). No TypeScript.
- React Router and Tailwind. Look up the newest stable versions online before adding any package.
- **Phone first.** Small, clear text. Light theme only: white background, black text, strong button colours.
- All API calls go through `src/services/api.js`. It adds the token, refreshes it once on 401, and turns `ErrorResponse` into a clear message.
- Every screen has a loading, an empty and an error state.
- Dates and times are shown in IST. Money is shown as ₹ with 2 decimals.
- Keep the access token in memory. How to refresh it is explained in the login guide (`git show f305c04:README.md`).

## 9.2 Folders, made so agents do not clash

```
frontend/
├── package.json, vite.config.js, index.html     WP7 only
└── src/
    ├── main.jsx, router.jsx                     WP7 only
    ├── services/api.js, services/auth.js        WP7 only
    ├── components/ui/                           WP7 only (Button, Table, Modal, Badge, Field, Page...)
    └── features/
        ├── auth/                                WP7
        ├── staff/     routes.jsx, pages, api.js WP8
        ├── owner/     routes.jsx, pages, api.js WP9
        ├── learner/   parent/   instructor/     WP10
        └── public/    signing page, shared report  WP10
```

WP7 creates an empty `routes.jsx` in **every** feature folder and connects all of them in `router.jsx`. After that, nobody else needs to touch the router.

## 9.3 Screens

| Who | Screens | WP |
|---|---|---|
| Everyone | Login, sign-up, verify email, forgot password, Google login, "no access" page | WP7 |
| Staff | Today page; enquiries and follow-ups; quick search; learner page with history; enrol and send form; documents; licence cases; RTO tests; timetable by day; book, move, cancel; "needs attention" list; vehicles, papers, services, fuel, breakdowns, fines; bills, payments, dues; messages | WP8 |
| Owner | Dashboard (today, week, month), reports and downloads, shared links, payroll, instructors and rates, expenses, courses, settings | WP9 |
| Learner (phone) | Next lesson and lessons left, free slots, book, move, cancel, progress, mock test, licence steps, bills, review | WP10 |
| Parent (phone) | Child's progress, lessons, licence, bills | WP10 |
| Instructor (phone) | Today's lessons, start and close, lesson note with skill ratings, breakdown report, own hours and pay | WP10 |
| No login | Sign the form at `/enrolment-forms/:token`, shared report at `/shared-reports/:token` | WP10 |

---

# 10. Tests

## 10.1 Test base (made by WP0)

- `driving-school/src/test/java/com/firstgear/support/IntegrationTestBase.java`: real PostgreSQL with Testcontainers, one container for all tests, clean tables before each test.
- `TestTokens.java`: makes a token for any role and email.
- `ArchitectureTest.java`: checks the module rules (AR2).
- Each package puts its tests only in `src/test/java/com/firstgear/<module>/`.

The first test run may need internet, because Maven must download its test libraries.

## 10.2 The 29 tests the plans require

None is written yet.

| # | Module | Test | Seen by hand |
|---|---|---|---|
| 01-1 | Learner | Converting carries over all details; a second convert makes nothing new | Second part passed. The first part has gaps (L2) |
| 01-2 | Learner | One day short of 18 is refused; on the 18th birthday accepted | Not tried |
| 01-3 | Learner | Licence of 1 Jan 2027: test on 30 Jan refused, 31 Jan accepted, 2 Jul refused | Not tried |
| 01-4 | Learner | No signature, no activation. A used or old link does not work | Partly fine |
| 01-5 | Learner | A new phone number changes the licence case, not the old enrolment | Not tried |
| 01-6 | Learner | The reminder job run twice sends once | Not tried |
| 01-7 | Learner | Learner A cannot open learner B's documents. A parent without permission gets 403 | **Fails** in one way (L11) |
| 01-8 | Learner | A second course uses the same documents | Not tried |
| 02-1 | Fleet | A fine during a lesson finds the instructor and learner | Needs lessons |
| 02-2 | Fleet | A fine with no trip gives NOT_FOUND | Fine |
| 02-3 | Fleet | A later name change does not alter an old fine | Not tried |
| 02-4 | Fleet | Reporting a breakdown twice returns the open one | **Fails** at the same moment (F7, fix waiting) |
| 02-5 | Fleet | The evening job extends a breakdown once only | Not tried |
| 02-6 | Fleet | New insurance keeps the old paper and clears the reminder | Not tried |
| 02-7 | Fleet | Breakdown and expired insurance: solving one does not free the vehicle | Not tried |
| 02-8 | Fleet | Fuel bill 2000 → 1500 lowers the month by 500 | Not tried |
| 02-9 | Fleet | Two fuel entries at once are both counted | **Fails** (F15, fix waiting) |
| 04-1 | Finance | 10,500 − 5,000 − 3,000 + two lessons at 450 = 3,400 due | Needs lessons |
| 04-2 | Finance | 10,500 gives 8,898.31 + 1,601.69 | **Fails** (M1) |
| 04-3 | Finance | A government fee has no GST and is not income | Fine |
| 04-4 | Finance | 50 bills at once: no gap, no repeat | Fine |
| 04-5 | Finance | The same payment twice is saved once | Saved once, but the answer is wrong when sent together (M21) |
| 04-6 | Finance | Two payments at once cannot pass the due amount | Fine |
| 04-7 | Finance | 120 hours at ₹200 = ₹24,000. A new rate does not change old lessons | First part fine |
| 04-8 | Finance | The same `LessonClosed` twice: one pay entry, one bill | Needs lessons |
| 04-9 | Finance | A November enquiry converted in December raises November's rate | Not tried |
| 04-10 | Finance | The nightly job corrects a changed summary | Not tried |
| 04-11 | Finance | A shared report stops after expiry and has no personal data | Not tried |
| 04-12 | Finance | Staff cannot open payroll or the owner's dashboard | Fine, but salaries leak through expenses (M5) |

## 10.3 New tests needed

**For every list endpoint:** no filter first, then each filter, then a wrong sort field, then `size=100000`.

**For Training (WP5, WP6)**

1. 20 people book the same slot at once: one gets it, 19 get 409 with other slots.
2. Back-to-back lessons are allowed. With pick-up, the travel time is protected.
3. The same learner cannot have two lessons at once with two instructors.
4. A woman-instructor request shows only women.
5. Cancel 3 hours before: not counted. 2 hours 59 minutes: counted.
6. 20 lessons used, then the next booking asks for ₹450.
7. Closing a lesson makes one pay entry, one usage row and one countdown step.
8. Closing twice answers 409 and changes nothing.
9. Leave added while someone is booking: never both.
10. A breakdown moves lessons; the ones that cannot move are listed; the breakdown itself is always saved.
11. No test-day car is free: the RTO test is **still saved** (E5).
12. An instructor cannot close another instructor's lesson.
13. An instructor or staff member never sees the hourly rate of others.
14. A cancelled enrolment cancels its future lessons.
15. A car without dual control cannot be booked.
16. The reminder is sent once, and again after a move.
17. A parent without permission gets 403 on progress.
18. Right answers are not in the mock-test response before submitting.
19. Three tests at 80% make the learner ready; one low score removes it.
20. A learner with two courses: closing a lesson changes only the right package (E1).

---

# 11. Work packages for parallel agents

13 packages, WP0 to WP12. **No two packages own the same file.** That is what makes parallel work safe.

## 11.1 Order

| Wave | Packages | Can run together? | Starts when |
|---|---|---|---|
| **0** | WP0 | **Alone.** It touches all modules | Now |
| **1** | WP1, WP2, WP3, WP4, WP5, WP6, WP7, WP11 | Yes, all eight | WP0 is merged |
| **2** | WP8, WP9, WP10 | Yes, all three | WP7 is merged. Each screen also needs its backend package |
| **3** | WP12 | Alone | Everything else is merged |

- **This server has 11 GB of memory.** Run at most **4 backend agents at once**, because each one builds Java and starts a database for its tests. Suggested first group: WP2, WP4, WP5, WP7. Second group: WP1, WP3, WP6, WP11.
- **If you have only one or two agents,** use this order: WP0, WP5, WP4, WP2, WP3, WP7, WP8, WP12, then the rest.

## 11.2 Priority inside the packages

1. Compile and freeze contracts (W1, R1, E1, E2, S11).
2. The six broken lists (X1 to X6).
3. Privacy and money: M5, L11, L28, M24, M25, M1 to M4, M26.
4. Training steps 1 to 3: instructors, booking, start and close.
5. Frontend: login, staff flow, signing page, instructor's phone, owner's dashboard.
6. Training step 4 and WP6: sick instructor, broken car, notes, mock tests.
7. Payroll gaps (M6, M7), overdue amount (M8), reminders on missed days (L13, F29, M9).
8. Dockerfiles, demo data, full rehearsal.
9. Everything else that is Medium, then Low.

## 11.3 Who owns which files

| Path | Owner |
|---|---|
| `auth-service/**` | **Nobody.** Do not change |
| `driving-school/pom.xml` | WP0. After that, ask the coordinator |
| `.../shared/event/**`, `.../shared/api/**`, `.../training/api/**` | WP0, then **frozen** |
| `.../shared/**` (the rest), `application.yml` | WP1 |
| `.../learner/**` | WP2 |
| `.../fleet/**` (with its `MODULE_README.md`) | WP3 |
| `.../finance/**` (with its `MODULE_README.md`) | WP4 |
| `.../training/schedule/**`, `.../training/MODULE_README.md` | WP5 |
| `.../training/progress/**` | WP6 |
| `driving-school/MODULE_README.md` | WP2 |
| `src/test/java/com/firstgear/support/**`, `ArchitectureTest.java` | WP0, then frozen |
| `src/test/java/com/firstgear/<module>/**` | The package of that module |
| `frontend/**` except `features/staff`, `owner`, `learner`, `parent`, `instructor`, `public` | WP7 |
| `frontend/src/features/staff/**` | WP8 |
| `frontend/src/features/owner/**` | WP9 |
| `frontend/src/features/learner/**`, `parent/**`, `instructor/**`, `public/**` | WP10 |
| `docker-compose.yml`, `docker/**`, `.env.example`, `.gitignore`, `scripts/**`, `docs/**`, `driving-school/README.md`, `README.md` | WP11 |
| `demo/**`, `src/test/java/com/firstgear/e2e/**` | WP12 |

`...` means `driving-school/src/main/java/com/firstgear`.

## 11.4 Migration numbers

**Never edit V1, V2, V3 or V5.** Each package may add only its own file.

| Number | Owner | Content |
|---|---|---|
| V4 | WP5 | Training: timetable |
| V6 | WP0 | Waiting fixes (already written) |
| V7 | WP1 | `stored_file`, `next_attempt_at` |
| V8 | WP2 | Learner preferences, unique rules, search indexes, request key for government fees |
| V9 | WP3 | Resolve note, no-overlap rule for trips typed by hand |
| V10 | WP4 | `replaces_invoice_id`, new `source_ref` rule, credit notes, tax per line |
| V11 | WP6 | Training: progress |
| V12 | WP12 | Only if the final check finds a problem |

## 11.5 Rules for every agent

1. Work in your own branch and folder. Never work in the main folder.

```bash
# from merge-work/, after WP0 is merged. Example for WP2
git worktree add ../wt-wp2 -b wp2-learner main
```

2. Use your own port and database, so agents do not disturb each other: port `8200 + package number`, database `ds_wp<number>`. Example for WP2: `SERVER_PORT=8202`, `ds_wp2`.
3. Change only files you own (11.3). If you need a change elsewhere, write it in your report under "Requests" and continue with a small temporary answer in your own folder.
4. **A frozen contract** (events, `TrainingApi`, `LessonQuery`) is changed only by the coordinator, in one small commit on `main`. Then everybody merges `main`.
5. Search online for the newest stable version before you add a library.
6. Write the failing test first, then the fix. Never delete or weaken a test.
7. Do not commit secrets, `.env`, keys, `target/` or `node_modules/`. Do not push unless you are told to.
8. Do not stop or delete containers that you did not start.
9. Finish with a short report: what changed, which IDs are done, test results as they really were, and requests.

**Done, for every package:** the app builds, all tests pass, it starts on an empty database, `git diff --name-only main` shows only your own files, and your module README is correct.

## 11.6 Text to give each agent

```
Read README.md in the repo root completely, then do package WP<N> only.
Follow sections 3.3 (module rules), 11.3 (file ownership), 11.4 (migration numbers)
and 11.5 (rules). Do not touch auth-service. Do not touch files of other packages.
Fix every flaw in section 7 that names WP<N>, highest severity first.
Write tests for each fix. Stop when the "Done when" list of WP<N> is true.
Report: IDs done, test output, open points, requests to other packages.
```

---

## WP0. Land the waiting fixes and freeze the contracts

**Wave 0. One agent, alone. Everything waits for it.**

- **Scope**
  1. Add the missing import (W1). Set both role mapping defaults to blank (R1).
  2. Read the full diff of the 43 files. Keep the good parts and commit them.
  3. Change the contracts once, for everybody:

| Contract | Change |
|---|---|
| `LessonClosed` | add `enrolmentId`, `learnerEmail` |
| `EnrolmentActivated` | add `hasLearnerLicence`, `preferredDays`, `preferredTimeFrom`, `preferredTimeTo`. Send empty values for now; WP2 fills them |
| `TrainingApi` | add `hasFutureLessons(UUID)`. The stub returns false |
| `ReservedTestCarResult` | add `held` and `reason`. The stub returns `held=false` and does not throw |
| `training.api.LessonQuery` | new, with a stub that returns empty (section 8.2) |
| `FileStorageService` | add `claimUpload(path, category, usedBy)`. For now it only checks that the file exists; WP1 completes it |

  4. Add the test base and the architecture test (10.1). Add all libraries that later packages need: Spring Mail and ArchUnit.
  5. Move Spring Boot to 3.4.13 (AR1).
  6. Write one test for each waiting fix: S1, S7, S9, L4, L5, L7, L9, L10, L12, L15, L19, L21, L26, F2, F4, F7, F11, F13, F15, F16, F18, F21, F25, M10, M22.
- **Files to touch:** `driving-school/**`
- **Do not touch:** `auth-service/**`, `docker-compose.yml`, `.env.example`, migrations V1, V2, V3 and V5
- **Done when:** the build is green, V6 runs on an empty database and on one that is already at V5, a `USER` token gets no access, all tests pass, and `git status` is clean.

## WP1. Shared base

- **Scope:** S2, S3, S5, S6, S8, S10, S12 to S21, S24, L8, L11 (the shared part), D7
- **Files to touch:** `shared/**` except `event` and `api`, `application.yml`, `V7__shared_hardening.sql`, `src/test/.../shared/**`
- **Do not touch:** any other module, `pom.xml`
- **Done when**
  - A 30 MB upload with a wrong link is refused without being read into memory.
  - An upload link works once. A text file named `.pdf` is refused.
  - The app does not start with the default file key, unless the profile is `dev`.
  - `open_time=banana` and `gst_rate_percent=abc` give 400.
  - 200 fast calls to a public link give 429.
  - An email really arrives in Mailpit. Two sender jobs at once send each message once.

## WP2. Learner and licence

- **Scope:** X1, X2, X6 first. Then L28, L29, L14, L20, L23, L24, L25, L31, L17, L41, L37, L11 (the learner part), E1, E2, E5 (the learner side), DB5, DB6, then all other rows marked WP2
- **Files to touch:** `learner/**`, `V8__learner_fixes.sql`, `src/test/.../learner/**`, `driving-school/MODULE_README.md`
- **Do not touch:** `shared/**`, other modules
- **Done when**
  - The 8 learner tests (01-1 to 01-8) pass.
  - All three lists work with every filter, right after a restart.
  - A second enrolment in the same course gives 409, and there is one bill.
  - Learner A cannot attach or read learner B's file.
  - An RTO test stays saved when no car can be held.

## WP3. Fleet

- **Scope:** X3, X4, X5 first. Then F6, F20, F22, F23, F26, F1, F3, then all other rows marked WP3
- **Files to touch:** `fleet/**`, `V9__fleet_fixes.sql`, `src/test/.../fleet/**`
- **Do not touch:** `shared/**`, other modules, `V3__fleet.sql`
- **Done when**
  - The 9 fleet tests (02-1 to 02-9) pass. Use sample events for 02-1.
  - An instructor can choose a vehicle and report a breakdown.
  - Changing only the cost of a service does not close it.
  - A fine with two matching trips shows both and picks none.
  - After start, `VehicleSaved` is sent for all 18 vehicles.
  - No answer contains a raw file path.

## WP4. Finance

- **Scope:** M5 first. Then M1 to M4, M24, M25, M26, M6, M7, M8, then all other rows marked WP4
- **Files to touch:** `finance/**`, `V10__finance_fixes.sql`, `src/test/.../finance/**`
- **Do not touch:** `shared/**`, other modules, `V5__finance.sql`
- **Done when**
  - The 12 finance tests (04-1 to 04-12) pass. Use sample `LessonClosed` events for 04-1, 04-7 and 04-8.
  - A STAFF token never sees a salary, in any endpoint.
  - ₹10,500 gives 8,898.31 + 800.85 + 800.84.
  - A cancelled bill can be made again with a new number.
  - A settled learner owes ₹0 and gets no reminder.
  - The same `requestKey` for another bill gives 409.
  - A lesson saved after payday is in the next payroll.

## WP5. Training: timetable

- **Scope:** T1 to T29 (section 8, steps 1 to 4), DB3, E3, E4, E5 (the training side), F12, L16, M13, M14
- **Files to touch:** `training/schedule/**`, `training/MODULE_README.md`, `V4__training.sql`, `src/test/.../training/schedule/**`
- **Do not touch:** `training/api/**` (frozen), `training/progress/**`, `shared/**`, other modules
- **Done when**
  - Training tests 1 to 16 and 20 (10.3) pass.
  - V4 runs on an empty database **and** on one that already has V5, V6 and later numbers.
  - Closing one lesson creates the pay entry in finance, the usage row in fleet and the countdown in learner.
  - `GET /slots` for 7 days uses a fixed number of queries.
  - Only OWNER can see hourly rates.

## WP6. Training: progress

- **Scope:** T30 to T34 (section 8, step 5)
- **Files to touch:** `training/progress/**`, `V11__training_progress.sql`, `src/test/.../training/progress/**`
- **Do not touch:** `training/schedule/**`, `training/api/**`, other modules
- **How to work before WP5 is ready:** use `LessonQuery` with a test double
- **Done when**
  - Training tests 12 and 17 to 19 pass.
  - At least 40 road-sign and rule questions exist, so a 15-question test changes each time.
  - `staff_note` never appears in a learner's or parent's answer.
  - `MockReadinessChanged` updates the licence case.

## WP7. Frontend base and login

- **Scope:** app skeleton, design, API client, login pages, empty route files for all features, S4 (ask for messages every 20 seconds)
- **Files to touch:** `frontend/**`, except pages inside the feature folders of WP8, WP9 and WP10
- **Do not touch:** both backends
- **Done when**
  - `npm run build` passes, and there is no TypeScript.
  - Login, refresh and logout work with `auth-service`. A test token can be pasted in development mode only.
  - Each role lands on its own start page. A wrong role sees "no access".
  - All pages work at 360 pixels wide.

## WP8. Frontend: staff screens

- **Scope:** the staff row in 9.3
- **Files to touch:** `frontend/src/features/staff/**`
- **Do not touch:** the rest of `frontend/`, both backends
- **Needs:** WP7, WP2, WP3, WP5, and WP4 for payments
- **Done when:** a staff member can take a new enquiry, convert it, enrol, send the form, take a payment, book the first lesson and report a breakdown, without Swagger and without typing the same data twice.

## WP9. Frontend: owner screens

- **Scope:** the owner row in 9.3
- **Files to touch:** `frontend/src/features/owner/**`
- **Do not touch:** the rest of `frontend/`, both backends
- **Needs:** WP7, WP4, and WP5 for instructors and rates
- **Done when:** the dashboard shows today, week and month; payroll goes from draft to approved to paid; a report downloads as PDF and Excel; a shared link can be made and stopped; settings show clear errors.

## WP10. Frontend: phone screens and public pages

- **Scope:** the learner, parent, instructor and "no login" rows in 9.3, and L6, M19 (the page)
- **Files to touch:** `frontend/src/features/learner/**`, `parent/**`, `instructor/**`, `public/**`
- **Do not touch:** the rest of `frontend/`, both backends
- **Needs:** WP7, WP5, WP6
- **Done when:** on a real phone, a learner signs the form with a finger, books and moves a lesson and takes a mock test; an instructor starts and closes a lesson and rates skills; a parent sees progress; the shared report looks like a page, not raw data.

## WP11. Run and deploy

- **Scope:** D1 to D6, D9 to D11, D13
- **Files to touch:** `docker-compose.yml`, `docker/**`, `.env.example`, `.gitignore`, `scripts/**`, `docs/**`, `driving-school/README.md`, `README.md`
- **Do not touch:** any source code. Put the `auth-service` Dockerfile in `docker/`, not in `auth-service/`
- **Steps**
  1. `git show f305c04:README.md > docs/AUTH_SERVICE.md`
  2. An init script that creates `auth_db` and `driving_school`. Every port is a variable.
  3. Dockerfiles for both backends and the frontend. Health checks. A volume for uploaded files.
  4. `scripts/make-keys.sh`, `scripts/check.sh`, and `scripts/dev-token.py` (from 5.2).
- **Done when:** on a clean machine, `cp .env.example .env`, `scripts/make-keys.sh` and `docker compose up -d` start everything, and the app opens at `http://100.85.230.18:<port>`.

## WP12. Demo data and final check

- **Scope:** D12, DB1, DB2, end-to-end test, rehearsal
- **Files to touch:** `demo/**`, `src/test/java/com/firstgear/e2e/**`, `V12` only if needed
- **Do not touch:** module code. Report bugs to the owner package
- **Steps**
  1. A script that loads data **through the API**, so all events run: 10 instructors, 60 learners, 40 enquiries, lessons, bills, payments, fines, breakdowns, services, fuel.
  2. All data loaded in one day shows as one day on the dashboard. For the demo database only, spread the dates over the last 30 days with an SQL script, then run the nightly money check once. That check does not rebuild counts of enquiries and lessons (M34), so the script must set those too.
  3. One end-to-end test: enquiry → trial → convert → enrol → sign → bill → pay → book → close lesson → payroll → RTO test → review.
  4. After all merges, set `out-of-order` back to false, if every database is new.
- **Done when:** the six stories in section 2.2 can be shown from start to end on a phone and a laptop, twice, with a restart between the two runs.

---

# 12. Decisions needed

Work can start without them. Agents use the default until the owner decides.

| # | Question | Default |
|---|---|---|
| 1 | Is an instructor paid for a late cancel or a no-show? | No. The PDF says they are paid for the hours they teach |
| 2 | Is a late-cancelled **extra** lesson charged? | Yes, the full ₹450 |
| 3 | Is the trial lesson paid? | Free (`trial_fee` is 0). A fee needs a bill for an enquiry, which the tables do not allow yet |
| 4 | May someone without a learner's licence book a driving lesson? | Yes, with a warning (`ll_check_mode = WARN`) |
| 5 | How much is refunded when a course is cancelled? | The owner types the amount. The screen suggests the price of unused lessons |
| 6 | Are instructors paid for theory and simulator classes? | No. Only driving lessons create pay |
| 7 | Is Redis needed now? | No. One server is enough for the demo. Add it before a second server |
| 8 | Which SMS or WhatsApp service? | None yet. Email only |
| 9 | May one learner have two courses at the same time? | Yes, if the courses are different |
| 10 | When will the five roles be in the `auth-service` roles table? | Until then, use test tokens (5.2) |

---

# 13. Reference

## 13.1 Endpoints that exist today

All start with `/api/v1`. Full details are in Swagger.

| Module | Endpoints |
|---|---|
| **Shared** | `/settings`, `/settings/{key}`; `/notifications`, `/notifications/{id}/read`, `/notifications/stream`; `/files/upload-url`, `/files/download-url`, `/files/content/{token}` (public); `/health/me` |
| **Learner** | `/courses`; `/enquiries` with `/follow-ups`, `/trial`, `/convert`, `/lost`; `/enrolments` with `/send-form`, `/activate`, `/cancel`; `/enrolment-forms/{token}` (public); `/learners` with `/history`, `/documents`; `/documents/{id}/verify`, `/reject`; `/licence-cases` with `/tests`, `/government-fees`; `/rto-tests/{id}/result`; `/search`; `/me/learner`, `/me/children`, `/me/reviews/{id}` |
| **Fleet** | `/vehicles` with `/dashboard`, `/odometer`, `/retire`, `/documents`, `/services`, `/fuel`, `/usage`; `/services/{id}`; `/breakdowns` with `/acknowledge`, `/in-repair`, `/resolve`; `/fines` with `/confirm-driver`, `/pay`; `/fleet/reminders`, `/fleet/costs` |
| **Finance** | `/invoices` with `/pdf`, `/cancel`, `/instalments`; `/payments` with `/receipt`, `/refund`; `/dues`; `/expenses`; `/payroll` with `/generate`, `/adjust`, `/approve`, `/pay`; `/dashboard`; `/reports/{type}` (json, pdf, xlsx, csv); `/report-shares`; `/shared-reports/{token}` (public); `/me/account`, `/me/children/{id}/account`, `/me/earnings` |
| **Training** | None yet |

## 13.2 Settings in the database

| Setting | Value now | Used by code today |
|---|---|---|
| `extra_lesson_price` | 450 | Yes |
| `gst_rate_percent`, `price_includes_gst` | 18, true | Yes |
| `ll_wait_days`, `ll_valid_months`, `retest_gap_days` | 30, 6, 7 | Yes |
| `close_time` | 20:00 | Yes, by fleet |
| `school_name`, `school_address`, `school_gstin` | empty | Yes |
| `breakdown_alert_phone`, `breakdown_alert_email` | empty | Yes |
| `open_time`, `late_cancel_hours`, `slot_step_minutes` | 06:00, 3, 15 | No, waits for Training |
| `pickup_buffer_before_min`, `pickup_buffer_after_min` | 15, 0 | No, waits for Training |
| `trial_fee`, `ll_check_mode` | 0, WARN | No, waits for Training |
| `mock_question_count`, `mock_pass_percent`, `mock_ready_percent`, `mock_ready_attempts` | 15, 60, 80, 3 | No, waits for Training |

## 13.3 Other documents

| File | What it is |
|---|---|
| `../plans/Driving_School_Management_System.pdf` | The problem |
| `../plans/00`, `01`, `02`, `04` | Plans for shared, learner, fleet and finance |
| `../REMAINING_FLOWS.md` | The earlier check. All its open points are included here, except its login rows (A1 to A8). For those, see the note in section 2.3 |
| `driving-school/README.md` | Merge notes. Partly out of date (D9) |
| `driving-school/MODULE_README.md` | Shared and learner details |
| `fleet/MODULE_README.md`, `finance/MODULE_README.md` | Module details, inside the Java folders |
| `git show f305c04:README.md` | The full `auth-service` guide |
