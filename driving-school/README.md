# FirstGear Driving School ERP (`driving-school`)

One Spring Boot application (a modular monolith) for FirstGear Driving School, Pune.
All modules share one process, one PostgreSQL database and one Flyway history. Each module owns its own
package and its own schema, and talks to the others only through `com.firstgear.shared`.

> **Status:** the modules have been merged and their contracts aligned by reading the code.
> The merged code has **not** been compiled, started or tested yet. See [What the tester must verify](#7-what-the-tester-must-verify).

- Java 21, Spring Boot 3.4.5, Maven, PostgreSQL, Flyway
- Port `8082`, base path `/api/v1`, business timezone `Asia/Kolkata`

## 1. Modules

| Module | Package | Schema | Migration | Owns | Details |
|---|---|---|---|---|---|
| shared (foundation) | `com.firstgear.shared` | `common` | `V1__foundation.sql` | Security, settings, notifications, file storage, events, error and page formats | [MODULE_README.md](MODULE_README.md) |
| learner | `com.firstgear.learner` | `learner` | `V2__learner.sql` | Enquiries, learners, documents, courses, enrolments, licence cases, RTO tests, reviews | [MODULE_README.md](MODULE_README.md) |
| fleet | `com.firstgear.fleet` | `fleet` | `V3__fleet.sql` | Vehicles, papers, service, fuel, breakdowns, fines, usage log, monthly cost | [fleet/MODULE_README.md](src/main/java/com/firstgear/fleet/MODULE_README.md) |
| training | *not built* | `training` (empty) | **V4 reserved** | Lessons, instructors, trials, test-car booking | none yet |
| finance | `com.firstgear.finance` | `finance` | `V5__finance.sql` | GST invoices, payments, dues, expenses, payroll, dashboard, reports | [finance/MODULE_README.md](src/main/java/com/firstgear/finance/MODULE_README.md) |

Module rules:

- A module never imports another module's classes and never joins or references another module's schema.
- Modules communicate through the event records in `com.firstgear.shared.event`, handled by `@EventListener` in the
  publisher's transaction. If a listener fails, the whole operation rolls back.
- The one synchronous call is `com.firstgear.shared.api.TrainingApi`. `StubTrainingApi` answers "not available yet"
  until the training module supplies a real bean.

### Event flow

| Event | Published by | Handled by |
|---|---|---|
| `EnquiryCreated`, `EnquiryConverted` | learner | finance (daily counts) |
| `EnrolmentActivated` | learner | finance (invoice, two instalments, learner account) |
| `EnrolmentCancelled`, `LearnerContactChanged` | learner | finance (settlement flag, contact copies) |
| `GovernmentFeeAdded` | learner | finance (separate non-GST bill) |
| `RtoTestResultRecorded` | learner | finance (first-attempt pass rate) |
| `LearnerBalanceChanged` | finance | learner (`fee_due`) |
| `VehicleCostRecorded` | fleet | finance (expense, matched on `sourceRef`) |
| `BreakdownReported` | fleet | finance (daily count) |
| `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain` | fleet | training (future) |
| `LearnerLicenceChanged` | learner | training (future) |
| `LessonStarted`, `LessonsReassigned` | training (future) | fleet |
| `LessonClosed` | training (future) | learner, fleet, finance |
| `TrialUpdated`, `MockReadinessChanged` | training (future) | learner |

## 2. How to run

Prerequisites: JDK 21, Maven 3.6.3+, PostgreSQL, and a running `auth-service` (see the [root README](../README.md)).

1. Create the database. The root `docker-compose.yml` only creates `auth_db`:

   ```sql
   CREATE DATABASE driving_school;
   ```

   The database user must be allowed to create schemas and the `pgcrypto` and `pg_trgm` extensions.

2. Set the environment and start the app from `driving-school/`:

   ```bash
   export DB_URL=jdbc:postgresql://localhost:5432/driving_school
   export DB_USERNAME=your_db_username
   export DB_PASSWORD=your_db_password
   export AUTH_ISSUER=http://localhost:8081
   export AUTH_JWK_SET_URI=http://localhost:8081/.well-known/jwks.json
   export STORAGE_SIGNING_SECRET="$(openssl rand -hex 32)"
   mvn spring-boot:run
   ```

   Add `-Dspring-boot.run.profiles=dev` for debug logging.

3. Open `http://localhost:8082/actuator/health` and `http://localhost:8082/swagger-ui.html`.
   Use the machine's own address instead of `localhost` when connecting from another device.

> **Do not load the root `.env` for this service as it is.** Its `DB_URL` points at `auth_db`, and `auth-service` reads
> the same variable name. Set `DB_URL` separately for each service.

### Configuration

Everything is in `src/main/resources/application.yml`. Fleet and finance need no keys of their own: they read business
values from `common.setting`, and their job times are fixed in code.

| Variable | Default | Purpose |
|---|---|---|
| `SERVER_PORT` | `8082` | HTTP port |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | `driving_school` on localhost, `postgres` / `postgres` | Database |
| `AUTH_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | Public keys of `auth-service` |
| `AUTH_ISSUER` | `http://localhost:8081` | Must equal `JWT_ISSUER` in `auth-service` exactly |
| `AUTH_AUDIENCE` | blank | Checked only when set; `auth-service` sends no `aud` |
| `AUTH_ROLE_CLAIM_PATH` | `roles` | Claim that holds the roles |
| `AUTH_HMAC_SECRET` | blank | HS256 fallback, used only when the JWKS URI is blank |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed CORS origin |
| `STORAGE_ROOT_DIR` | `./data/private-storage` | Private file storage |
| `STORAGE_SIGNING_SECRET` | insecure placeholder | Signs file links. **Always override outside local development** |
| `STORAGE_UPLOAD_TTL_SECONDS`, `STORAGE_DOWNLOAD_TTL_SECONDS` | `900`, `300` | Lifetime of file links |
| `NOTIFICATION_POLL_INTERVAL_MS` | `60000` | Notification sender interval |
| `LICENCE_REMINDER_CRON` | `0 0 8 * * *` | Licence reminder time |

Set `school_name`, `school_address`, `school_gstin`, `breakdown_alert_phone` and `breakdown_alert_email` through
`PATCH /api/v1/settings/{key}` (`OWNER`). They are seeded blank, and the school details are printed on GST bills.

### Scheduled jobs (Asia/Kolkata)

| Time | Module | Job |
|---|---|---|
| every minute | shared | Send pending notifications |
| 02:00 | finance | Recalculate the last 35 days of money summaries |
| 06:05 | fleet | Block vehicles with expired insurance; paper and service reminders |
| 08:00 | learner | Licence expiry and eligibility reminders |
| 08:30 | finance | Due-payment reminders |
| 19:00 | fleet | Extend unresolved breakdowns to the next day |

## 3. Authentication

This app has no login, users or passwords. `auth-service` issues RS256 access tokens, and this app verifies them:

1. The client logs in at `auth-service` (`POST /auth/login`) and sends `Authorization: Bearer <accessToken>` here.
2. The signature is checked against the keys at `AUTH_JWK_SET_URI`, then the issuer and expiry.
3. Roles come from the `roles` claim. A token without at least one of `OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`,
   `PARENT` is rejected with `401`.
4. Learners, parents and instructors are matched to their records by the token's `email`.

No token is needed for `/actuator/health`, `/actuator/info`, Swagger, `/api/v1/enrolment-forms/**`,
`/api/v1/shared-reports/**` and `/api/v1/files/content/**`. The last three are protected by a token in the URL.

### Blocker: `auth-service` does not issue these roles yet

`auth-service` is seeded with `USER` and `ADMIN` only, and its admin API refuses any other role name. Until that
changes, **every normal `auth-service` token gets `401` here**. `auth-service` was deliberately left unmodified.

For testing, the roles can be added as data in `auth_db`. This has not been run yet:

```sql
INSERT INTO roles (name) VALUES ('OWNER'), ('STAFF'), ('INSTRUCTOR'), ('LEARNER'), ('PARENT')
ON CONFLICT (name) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.name = 'OWNER'
WHERE u.email = 'owner@example.com'
ON CONFLICT (user_id, role_id) DO NOTHING;
```

Log in again afterwards to get a token with the new role. The lasting fix is for `auth-service` to support these roles.

## 4. Migration order

All files are in `src/main/resources/db/migration`; the history table is `common.flyway_schema_history`.

| Order | File | Creates |
|---|---|---|
| 1 | `V1__foundation.sql` | Extensions, all 5 schemas, `common` tables, 23 settings |
| 2 | `V2__learner.sql` | 10 learner tables, 4 courses |
| 3 | `V3__fleet.sql` | 8 fleet tables, 12 cars, 6 scooters and their papers |
| 4 | *V4 reserved for training* | nothing yet |
| 5 | `V5__finance.sql` | 12 finance tables, FY 2026-27 number series |

- The gap at V4 is intentional. Do not renumber V5 or use V4 for anything else.
- `spring.flyway.out-of-order` is `true` so that V4 can still run on databases already at V5.
- There are no foreign keys between schemas. Never edit a migration that has already run; add a new version.
- Hibernate runs with `ddl-auto: validate`, so the app will not start if entities and tables disagree.

## 5. Contracts aligned during the merge

Fleet and finance were written before the foundation existed, so they guessed some shared contracts. Their code now uses
the real ones; `shared` and `learner` Java code did not change. **Where a module README describes an older contract, this table wins.**

| Area | Guessed by fleet / finance | Now |
|---|---|---|
| `PageResponse`, `ErrorResponse` | `shared.dto` | `shared.dto.response`; `fieldErrors` is a list of `{field, message}` |
| Current user | `CurrentUser` injected as a bean | `CurrentUserProvider`; `CurrentUser` is a record and `role()` is an enum |
| Rule violations | `BusinessRuleException` | `BadRequestException` (400, same error codes) |
| Settings | `getValue` | `getString` |
| Notifications | `queueUrgent`, `queueNormal` | `enqueue(EnqueueCommand)` |
| `VehicleCostRecorded` | fleet sent a delta, finance expected a total | carries both; finance stores `newAmount`. A deleted bill becomes a `0.00` expense |
| `GovernmentFeeAdded` | finance built its own reference | finance uses the event's `sourceRef` |
| `LessonsReassigned` | parsed from `sourceRef` | uses `breakdownId` |
| Other event fields | `startedAt`, `testedOn`, `reportedOn`, `lessonDate`, `chargeAmount` | `fromAt`, `testOn`, `reportedAt`, `taughtOn`, `extraChargeAmount` |

Behaviour that follows from the shared contracts:

- `VehicleSaved` has no `bookable` flag. Training must derive it:
  `status != RETIRED && (vehicleType == SCOOTER || dualControl)`.
- `VehicleUnavailable` has one `reason` text. The kind of block is the `sourceRef` prefix:
  `BREAKDOWN:`, `SERVICE:` or `INSURANCE:`.
- `VehicleAvailableAgain` has no reason, so the note entered when resolving a breakdown is only written to the log.
- `VehicleCostRecorded` has no bill path, so vehicle expenses start without one. Staff can add it on the expense.
- `LessonClosed` has no learner email, so finance uses the email on the learner's account.
- In-app fleet alerts have no recipient email. In this system a recipient email makes an alert private to that person,
  which would hide it from staff. The SMS and email breakdown alerts still go to the configured contact.

## 6. Known gaps

- **Roles:** see the blocker in section 3.
- **Training is not built.** Booking a trial returns `501`. Booking an RTO test saves it with a warning and an urgent
  staff alert. Nothing publishes the lesson events, so usage logs, fine tracing, teaching entries and lesson bills have
  no live data yet.
- **Test-due reminder:** `DueReminderService.scheduleTestDueReminder` is not called by anything, because no
  "test booked" event exists.
- **Fuel date changes:** moving a fuel bill to another day in the same month without changing its amount publishes no
  event, so the finance expense keeps the old date.

## 7. What the tester must verify

Work in this order. Steps 1 to 3 must pass before anything else is worth testing.

1. **Build:** `mvn clean verify` succeeds. This is the first compile of the merged code.
2. **Startup on an empty database:**
   - Flyway applies V1, V2, V3 and V5 in that order, and Hibernate validation passes.
   - There are 23 settings, 4 courses and 18 vehicles. A second start applies nothing.
   - `docker-compose.yml` uses PostgreSQL 18; check the startup log for Flyway version warnings.
3. **Authentication:** once the roles exist, a real `auth-service` token works on `GET /api/v1/health/me`. Expired,
   tampered, wrong-issuer and `USER`-only tokens get `401`.
4. **Module checklists:**
   - Foundation and learner: [MODULE_README.md, section 7](MODULE_README.md)
   - Fleet: [fleet/MODULE_README.md, section 9](src/main/java/com/firstgear/fleet/MODULE_README.md)
   - Finance: [finance/MODULE_README.md, section 7](src/main/java/com/firstgear/finance/MODULE_README.md)
5. **List endpoints with no filters**, then with each filter, especially vehicles, fuel, usage, learners and enquiries.
   Their optional filters use `:param IS NULL`, which PostgreSQL can reject for untyped nulls.

**Verify last: flows that cross modules.** No single module could test these.

1. **Enrolment to bill:** sign an enrolment through the public link with no token. One invoice and two instalments are
   created, and the learner's `fee_due` matches. Record a payment and check that `fee_due` drops.
2. **Government fee:** creates its own non-GST bill and does not change school income.
3. **Vehicle cost to expense:** a fuel bill of 2000 creates a `FUEL` expense of 2000. Correcting it to 1500 leaves
   one expense of 1500 and lowers the daily total by 500. Moving it to another month moves the expense. Deleting it
   leaves `0.00`. No expense is ever negative.
4. **Other vehicle costs:** a paper, a service, a breakdown repair and a fine each create one expense in the right category.
5. **Breakdown:** staff see the in-app alert even when `breakdown_alert_email` is set, and the dashboard count rises by
   one. A custom `blockedUntil` is honoured for `OWNER` and `STAFF` and ignored for `INSTRUCTOR`.
6. **Contact change:** a new phone number reaches the finance account and open instalments, but not issued bills.
7. **RTO result:** a first driving attempt updates the first-attempt figures once.
8. **Rollback:** if finance fails while an enrolment is being activated, the enrolment is not activated either.
9. **Access across modules:** `STAFF` gets `403` on payroll, dashboard, reports and fleet costs. A learner or parent
   cannot read another learner's account.
10. **Lesson events:** publish `LessonStarted`, `LessonClosed` and `LessonsReassigned` from an integration test, since
    no endpoint can trigger them. Sending the same `LessonClosed` twice creates only one teaching entry and one bill.
