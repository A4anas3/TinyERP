# Fleet Module (`com.firstgear.fleet`)

## 1. What Was Built

Complete backend implementation of the **Fleet module** for **FirstGear Driving School, Pune** in schema `fleet`, following Prompt 0 (`00_Foundation_Prompt.md`), Prompt 2 (`02_Fleet_Module.md`), and the hackathon rules:

- **Migration & Seed (`V3__fleet.sql`)**: Creates sequence `fleet.breakdown_no_seq`, all 8 tables in schema `fleet`, all CHECK constraints, foreign keys (intra-schema only), unique & partial unique indexes, performance indexes, and development seeds for `CAR-01`..`CAR-12` (all dual-control) and `SCOOTER-01`..`SCOOTER-06` plus current `INSURANCE`, `PUC` (non-electric), and `FITNESS` documents.
- **No cross-schema joins, no JPA relationships**: Plain `UUID` references and copied/snapshot columns only.
- **No `@Data` on entities**: Uses Lombok `@Getter`, `@Setter`, `@NoArgsConstructor`, `@AllArgsConstructor`, `@SuperBuilder`/`@Builder`.
- **Explicit top-level imports only**: Zero wildcard imports.
- **Java record DTOs** split into `dto.request` and `dto.response` with Bean Validation and optimistic locking `version` checks (409 `STALE_VERSION`).
- **Atomic PostgreSQL cost aggregation** (`INSERT ... ON CONFLICT DO UPDATE`) in `fleet.vehicle_monthly_cost` so concurrent fuel fills and bill edits/deletes never lose updates.
- **Idempotent breakdown reporting & evening auto-extension** (`19:00 Asia/Kolkata`).
- **V9 migration (`V9__fleet_fixes.sql`)**: Adds `fleet.breakdown.resolve_note` (F10) and `ex_vehicle_usage_log_manual_no_overlap` exclusion constraint (`btree_gist`) preventing overlapping manual trips (F26).
- **Daily compliance & reminder scheduler** (`00:05 Asia/Kolkata` + startup via `FleetStartupInitializer`) for missing/expired insurance blocking (F3) and catch-up paper reminders keyed by paper ID (F28, F29).
- **Startup event replay (`FleetStartupInitializer`)**: Publishes `VehicleSaved` for every vehicle on startup so consumers learn about V3 seeded rows (F20).
- **Signed file links (`FleetFileUrls`)**: No fleet response DTO exposes raw storage paths; all return short-lived signed URLs + expiry timestamps (F19).
- **Shared base reuse (S23)**: All fleet entities extend `com.firstgear.shared.entity.BaseEntity` (`FleetBaseEntity` removed), and `FleetTimeUtils` delegates timezone/date helpers to `com.firstgear.shared.util.BusinessTime`.
- **Same-transaction Spring `@EventListener` integration** for `LessonStarted`, `LessonClosed`, and `LessonsReassigned`.

> **Note:** No tests, builds, apps, or Docker commands were executed per hackathon rules. Integration and verification are handled centrally after merging with Foundation and the other modules.

---

## 2. Files Created & Purpose

### Flyway Migration
- `driving-school/src/main/resources/db/migration/V3__fleet.sql` — Creates `fleet.breakdown_no_seq`, all 8 `fleet.*` tables, constraints, indexes, and seeds (`CAR-01`..`CAR-12`, `SCOOTER-01`..`SCOOTER-06`, and current documents).

### Entities & Enums (`com.firstgear.fleet.entity`)
- `FleetBaseEntity.java` — `@MappedSuperclass` with the 5 common columns (`id`, `created_at`, `updated_at`, `created_by_email`, `version`) and `@PrePersist`/`@PreUpdate` timestamps.
- `Vehicle.java` — `fleet.vehicle` (all dashboard fields, paper expiry copies, service dates/km, breakdown count).
- `VehicleDocument.java` — `fleet.vehicle_document` (history preserved via `is_current`).
- `ServiceRecord.java` — `fleet.service_record`.
- `FuelLog.java` — `fleet.fuel_log`.
- `Breakdown.java` — `fleet.breakdown`.
- `VehicleUsageLog.java` — `fleet.vehicle_usage_log` (no FK, plain `vehicle_id`).
- `TrafficFine.java` — `fleet.traffic_fine` (frozen snapshots of instructor/learner/driver).
- `VehicleMonthlyCost.java` — `fleet.vehicle_monthly_cost` (unique per `(vehicle_id, month)`).
- Enums: `VehicleType`, `FuelType`, `TransmissionType`, `VehicleStatus`, `VehicleDocType`, `ServiceType`, `ServiceStatus`, `FuelUnit`, `BreakdownStatus`, `UsagePurpose`, `FineTraceStatus`, `FinePaymentStatus`.

### Repositories (`com.firstgear.fleet.repository`)
- `VehicleRepository.java` — DB-filtered JPQL constructor projection into `VehicleSummaryResponse` (omits `chassisNo`/`engineNo`), dashboard counts, service-due and expired-insurance queries.
- `VehicleDocumentRepository.java` — Filtered paged queries, `markPreviousNotCurrent` (flushed before insert for partial unique index), expiry lookups/counts.
- `ServiceRecordRepository.java` — Filtered paged queries, active `IN_GARAGE` existence check.
- `FuelLogRepository.java` — Filtered paged queries, previous fuel log lookup for `km_since_last`.
- `BreakdownRepository.java` — `nextBreakdownSequence()`, open breakdown check, filtered paged queries, `findByStatusNotAndBlockedUntilBefore` for idempotent evening extension.
- `VehicleUsageLogRepository.java` — Lesson lookup, filtered paged queries, strict time-window match (`findMatchingByTimeWindow`), nearby trip lookups (`BEFORE`/`AFTER`), open/future lesson check for retirement.
- `TrafficFineRepository.java` — Duplicate challan check, unpaid count, filtered paged queries.
- `VehicleMonthlyCostRepository.java` — `addAtomicDelta(...)` native PostgreSQL upsert (`INSERT ... ON CONFLICT DO UPDATE`).

### Request DTOs (`com.firstgear.fleet.dto.request`)
- `RegisterVehicleRequest.java`
- `UpdateVehicleRequest.java` (excludes `status` and `odometerKm`; requires `version`)
- `CorrectOdometerRequest.java` (OWNER-only mistake correction with reason & `version`)
- `RetireVehicleRequest.java` (OWNER-only; requires `version`)
- `AddVehicleDocumentRequest.java`
- `UpdateVehicleDocumentRequest.java` (allows cost/metadata correction; requires `version`)
- `PlanServiceRequest.java`
- `CompleteServiceRequest.java` (supports transitioning `PLANNED`/`IN_GARAGE`/`DONE`/`CANCELLED`; requires `version`)
- `AddFuelRequest.java`
- `UpdateFuelRequest.java` (supports bill correction with atomic delta; requires `version`)
- `ReportBreakdownRequest.java`
- `ResolveBreakdownRequest.java` (requires `version`)
- `AddUsageRequest.java`
- `AddFineRequest.java`
- `ConfirmDriverRequest.java` (requires `version`)
- `PayFineRequest.java` (supports `PAID` or `CONTESTED`; requires `version`)

### Response DTOs (`com.firstgear.fleet.dto.response`)
- `VehicleSummaryResponse.java` (intentionally excludes `chassisNo` and `engineNo`)
- `VehicleDetailResponse.java` (includes `chassisNo`, `engineNo`, `blocked`, `activeBlockReasons`)
- `FleetDashboardResponse.java`
- `VehicleDocumentResponse.java`
- `ServiceResponse.java`
- `FuelResponse.java`
- `BreakdownResponse.java` (includes `lessonsAffected`, `lessonsMoved`, `lessonsPending`, `hasRemainingBlock`, `remainingBlockReason`)
- `UsageResponse.java`
- `NearbyTripResponse.java`
- `FineResponse.java` (includes `nearbyTrips` when `NOT_FOUND`)
- `FleetReminderResponse.java`
- `VehicleCostResponse.java` (OWNER only)

### Mappers (`com.firstgear.fleet.mapper`)
- `VehicleMapper.java`
- `VehicleDocumentMapper.java`
- `ServiceRecordMapper.java`
- `FuelLogMapper.java`
- `BreakdownMapper.java`
- `VehicleUsageLogMapper.java`
- `TrafficFineMapper.java`
- `VehicleMonthlyCostMapper.java`

### Services & Scheduler (`com.firstgear.fleet.service`)
- `FleetTimeUtils.java` — `Asia/Kolkata` business timezone helpers, `monthStart`, registration/code normalization, time parsing.
- `FleetCostService.java` — Atomic monthly cost/metric updates + `VehicleCostRecorded` event publishing + OWNER cost query.
- `FleetReminderService.java` — Live paper expiry (≤30d / expired) and service due (≤7d / ≤300km / overdue) reminders.
- `VehicleService.java` — Register/list/detail/update/correct odometer/retire/dashboard, paper expiry sync, active block reason computation, odometer monotonicity check, `VehicleSaved` publisher.
- `VehicleDocumentService.java` — Paper add/renewal (keeps old as history), metadata/cost correction with atomic delta, releases `INSURANCE:{vehicleId}` block on valid renewal.
- `ServiceRecordService.java` — Plan/update/start/complete/cancel service, publishes `VehicleUnavailable`/`VehicleAvailableAgain` with `SERVICE:{id}`, updates next service copies & odometer, atomic service cost delta.
- `FuelLogService.java` — Add/update/delete/list fuel logs, `km_since_last` calculation, monotonic odometer enforcement, atomic cost deltas (supports Test 8 & Test 9).
- `BreakdownService.java` — Idempotent breakdown reporting (Test 4), urgent notification queuing via `NotificationService`, acknowledge/in-repair/resolve, downtime calculation, atomic breakdown/downtime/repair-cost updates, scoped `BREAKDOWN:{id}` release preserving other blocks (Test 7).
- `VehicleUsageLogService.java` — Manual trip logging, filtered paging, strict time-window matching and `BEFORE`/`AFTER` nearby trip lookups.
- `TrafficFineService.java` — Fine entry with strict usage-log tracing (Test 1, Test 2, Test 3), driver confirmation, payment/contest status updates, atomic fine cost delta.
- `FleetScheduler.java` —
  - `extendUnresolvedBreakdowns()` (`0 0 19 * * *` `Asia/Kolkata`): idempotently extends unresolved breakdowns once per evening (Test 5).
  - `runDailyComplianceAndReminderCheck()` (`0 5 6 * * *` `Asia/Kolkata`): publishes `VehicleUnavailable` (`INSURANCE:{vehicleId}`, no end time) for expired insurance and queues deduplicated notifications at 30/15/7/1/0 days before expiry, daily after expiry, and 7d/300km before service.

### Listener (`com.firstgear.fleet.listener`)
- `TrainingEventListener.java` — `@EventListener` for `LessonStarted`, `LessonClosed`, and `LessonsReassigned`.

### Controllers (`com.firstgear.fleet.controller`)
- `VehicleController.java`
- `VehicleDocumentController.java`
- `ServiceRecordController.java`
- `FuelLogController.java`
- `BreakdownController.java`
- `TrafficFineController.java`
- `VehicleUsageLogController.java`
- `FleetReportController.java`

---

## 3. Database Tables (`schema = fleet`)

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `fleet.vehicle` | Single-table fleet dashboard & specs | Unique `code`, unique normalized `registration_no`, CHECKs on type/fuel/transmission/status/odometer/breakdown_count; idx `(vehicle_type, status)`, `next_paper_expiry_on`, `next_service_on` |
| `fleet.vehicle_document` | Vehicle papers & renewal history | FK → `vehicle(id)`; partial unique `(vehicle_id, doc_type) WHERE is_current = true AND doc_type <> 'OTHER'`; idx `expires_on`, `vehicle_id` |
| `fleet.service_record` | Scheduled & repair garage records | FK → `vehicle(id)`; CHECK `planned_to > planned_from`; idx `(vehicle_id, status)`, `planned_from DESC` |
| `fleet.fuel_log` | Fuel/CNG/EV fills | FK → `vehicle(id)`; CHECK `quantity > 0`, unit enum; idx `(vehicle_id, filled_at DESC)` |
| `fleet.breakdown` | Breakdown reports & reassignment counts | FK → `vehicle(id)`; unique `breakdown_no`; partial unique `(vehicle_id) WHERE status <> 'RESOLVED'`; idx `(status, reported_at DESC)` |
| `fleet.vehicle_usage_log` | Trips for fine tracing (no FK) | Partial unique `(lesson_id) WHERE lesson_id IS NOT NULL`; CHECK `to_at IS NULL OR to_at >= from_at`; idx `(vehicle_id, from_at, to_at)` |
| `fleet.traffic_fine` | Challans with snapshot driver info | FK → `vehicle(id)`; unique `challan_no`; idx `(vehicle_id, offence_at DESC)`, `payment_status` |
| `fleet.vehicle_monthly_cost` | Pre-aggregated monthly vehicle cost & metrics | Unique `(vehicle_id, month)`; CHECK `month = date_trunc('month', month)::date`; idx `month` |

Sequence: `fleet.breakdown_no_seq` (for `BD-YYYY-NNNN` numbers).

---

## 4. REST Endpoints (`/api/v1`)

| Method & Path | Roles | Notes |
|---|---|---|
| `GET /api/v1/vehicles/options` | `OWNER`, `STAFF`, `INSTRUCTOR` | Minimal dropdown list (`id`, `code`, `registrationNo`) excluding retired vehicles (F6) |
| `POST /api/v1/vehicles` | `OWNER`, `STAFF` | Registers vehicle; publishes `VehicleSaved` |
| `GET /api/v1/vehicles` | `OWNER`, `STAFF` | Paged/sorted/filtered summary list (no chassis/engine no) |
| `GET /api/v1/vehicles/dashboard` | `OWNER`, `STAFF` | Status/type counts, open breakdowns, due papers/services, unpaid fines, top 20 urgent reminders |
| `GET /api/v1/vehicles/{id}` | `OWNER`, `STAFF` | Full detail including `chassisNo`, `engineNo`, `blocked`, `activeBlockReasons` |
| `PATCH /api/v1/vehicles/{id}` | `OWNER`, `STAFF` | Updates editable details (requires `version`); publishes `VehicleSaved` |
| `PATCH /api/v1/vehicles/{id}/odometer` | `OWNER` | Rule 12 correction with mandatory `reason` & `version` |
| `POST /api/v1/vehicles/{id}/retire` | `OWNER` | Blocks if open breakdown, `IN_GARAGE` service, or open/future lesson usage; publishes `VehicleSaved` |
| `POST /api/v1/vehicles/{vehicleId}/documents` | `OWNER`, `STAFF` | Renews paper, keeps old as history, updates expiry copies, clears insurance block, records paper cost |
| `GET /api/v1/vehicles/{vehicleId}/documents` | `OWNER`, `STAFF` | Paged documents (`docType`, `currentOnly`) |
| `PATCH /api/v1/vehicles/{vehicleId}/documents/{docId}` | `OWNER`, `STAFF` | Updates metadata/cost (atomic cost delta); re-syncs vehicle expiry if current |
| `DELETE /api/v1/vehicles/{vehicleId}/documents/{docId}` | `OWNER`, `STAFF` | Deletes paper, promotes previous paper if current, re-syncs insurance, publishes cost=0 (F17) |
| `POST /api/v1/vehicles/{vehicleId}/services` | `OWNER`, `STAFF` | Plans service; publishes `VehicleUnavailable` (`SERVICE:{id}`) |
| `GET /api/v1/vehicles/{vehicleId}/services` | `OWNER`, `STAFF` | Paged services (`status`, `serviceType`) |
| `PATCH /api/v1/services/{id}` | `OWNER`, `STAFF` | Keeps old status if omitted (F22), enforces lifecycle transitions & allows editing planned dates (F23), updates cost atomically |
| `DELETE /api/v1/services/{id}` | `OWNER`, `STAFF` | Deletes service, releases active block if needed, publishes cost=0 (F17) |
| `POST /api/v1/vehicles/{vehicleId}/fuel` | `OWNER`, `STAFF`, `INSTRUCTOR` | Adds fuel entry, enforces odometer monotonicity, atomic monthly cost + km |
| `GET /api/v1/vehicles/{vehicleId}/fuel` | `OWNER`, `STAFF`, `INSTRUCTOR` | Paged fuel logs (`from`, `to`) |
| `PATCH /api/v1/vehicles/{vehicleId}/fuel/{fuelId}` | `OWNER`, `STAFF` | Corrects fuel bill with atomic delta (cross-month safe) |
| `DELETE /api/v1/vehicles/{vehicleId}/fuel/{fuelId}` | `OWNER`, `STAFF` | Deletes fuel entry and atomically subtracts cost & km |
| `POST /api/v1/breakdowns` | `OWNER`, `STAFF`, `INSTRUCTOR` | Idempotent open-breakdown return; blocks until close time; urgent alert; publishes `VehicleUnavailable` & `BreakdownReported` |
| `GET /api/v1/breakdowns` | `OWNER`, `STAFF` | Paged breakdowns (`vehicleId`, `status`) |
| `POST /api/v1/breakdowns/{id}/acknowledge` | `OWNER`, `STAFF` | Marks `ACKNOWLEDGED` |
| `POST /api/v1/breakdowns/{id}/in-repair` | `OWNER`, `STAFF` | Marks `IN_REPAIR` |
| `POST /api/v1/breakdowns/{id}/resolve` | `OWNER`, `STAFF` | Resolves, persists `resolveNote` (F10), computes downtime, releases `BREAKDOWN:{id}` block while preserving other active blocks |
| `PATCH /api/v1/breakdowns/{id}/repair-cost` | `OWNER`, `STAFF` | Corrects breakdown repair cost and publishes `VehicleCostRecorded` delta (F17) |
| `POST /api/v1/fines` | `OWNER`, `STAFF` | Strict usage-log trace (`MATCHED`, or `NOT_FOUND` with `BEFORE`/`AFTER` or ambiguous `MATCH` candidates, F26); atomic fine cost |
| `PATCH /api/v1/fines/{id}` | `OWNER`, `STAFF` | Updates fine, retraces if `offenceAt` changed, publishes cost delta (F17) |
| `DELETE /api/v1/fines/{id}` | `OWNER`, `STAFF` | Deletes fine and publishes cost=0 (F17) |
| `POST /api/v1/fines/{id}/retrace` | `OWNER`, `STAFF` | Retraces an unconfirmed fine against current usage logs including open trips (F14) |
| `GET /api/v1/fines` | `OWNER`, `STAFF` | Paged fines (`vehicleId`, `traceStatus`, `paymentStatus`) |
| `GET /api/v1/fines/{id}` | `OWNER`, `STAFF` | Fine detail with nearby trips if `NOT_FOUND` |
| `POST /api/v1/fines/{id}/confirm-driver` | `OWNER`, `STAFF` | Confirms driver name (`CONFIRMED`), records confirmer email & note |
| `POST /api/v1/fines/{id}/pay` | `OWNER`, `STAFF` | Marks `PAID` (with `paidOn`) or `CONTESTED` |
| `GET /api/v1/vehicles/{vehicleId}/usage` | `OWNER`, `STAFF` | Paged usage logs (`purpose`, `from`, `to`) |
| `POST /api/v1/vehicles/{vehicleId}/usage` | `OWNER`, `STAFF` | Adds manual `GARAGE`/`OTHER`/etc. usage trip |
| `GET /api/v1/fleet/reminders` | `OWNER`, `STAFF` | Active paper & service reminders |
| `GET /api/v1/fleet/costs?month=` | `OWNER` | Monthly vehicle running costs (`month` accepts `YYYY-MM` or `YYYY-MM-DD`) |

---

## 5. Events Published & Listened (`com.firstgear.shared.event`)

### Published
- `VehicleSaved(vehicleId, code, registrationNo, vehicleType, transmission, fuelType, dualControl, status, bookable)`
- `VehicleUnavailable(vehicleId, vehicleCode, sourceRef, reasonType, blockedFrom, blockedUntil, reason)`
  - `sourceRef` format: `BREAKDOWN:{breakdownId}`, `SERVICE:{serviceId}`, `INSURANCE:{vehicleId}` (`blockedUntil = null` for expired insurance).
- `VehicleAvailableAgain(vehicleId, vehicleCode, sourceRef, availableFrom, reason)`
  - Always scoped to the exact `sourceRef` being lifted so overlapping blocks (e.g., breakdown + expired insurance) stay intact.
- `BreakdownReported(breakdownId, breakdownNo, vehicleId, vehicleCode, reportedAt, problem, location)`
- `VehicleCostRecorded(vehicleId, vehicleCode, category, sourceId, occurredOn, amountDelta, description, actorEmail)`
  - `category` values: `FUEL`, `SERVICE`, `PAPER`, `FINE`. Negative deltas are published when bills are lowered or deleted.

### Listened (`@EventListener`, same transaction)
- `LessonStarted(lessonId, lessonNo, vehicleId, vehicleCode, registrationNo, purpose, startedAt, instructorId, instructorName, learnerId, learnerName, startKm)`
- `LessonClosed(lessonId, closedAt, endKm)` — Only closes an existing row; never creates one if the lesson never started.
- `LessonsReassigned(sourceRef, lessonsAffected, lessonsMoved, lessonsPending)` — Matches `sourceRef` starting with `BREAKDOWN:`.

---

## 6. Assumed Shared Foundation Contracts (Align at Integration)

Because Foundation is built in parallel in another clone, these exact `com.firstgear.shared.*` contracts were assumed and should be aligned/adapted during merge:

1. `com.firstgear.shared.security.CurrentUser`:
   - `String email()` (lowercased)
   - `String role()` (`OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`, `PARENT`)
2. `com.firstgear.shared.dto.PageResponse<T>`:
   - Static factory `PageResponse.from(Page<T> page)` returning `items`, `page`, `size`, `totalItems`, `totalPages`.
3. `com.firstgear.shared.exception.*`:
   - `ResourceNotFoundException(String code, String message)` → HTTP 404
   - `ConflictException(String code, String message)` → HTTP 409
   - `BusinessRuleException(String code, String message)` → HTTP 400 / 422
4. `com.firstgear.shared.service.SettingService`:
   - `String getValue(String key, String defaultValue)` (reads `common.setting` keys `close_time`, `breakdown_alert_phone`, `breakdown_alert_email`).
5. `com.firstgear.shared.service.NotificationService`:
   - `queueUrgent(channel, recipientRole, recipientName, recipientPhone, recipientEmail, templateCode, title, body, refType, refId, dedupeKey)`
   - `queueNormal(...)` (same parameters; writes `common.notification` inside caller transaction with dedupe check).
6. Events in `com.firstgear.shared.event` matching the record signatures listed in Section 5 above.
7. `@EnableScheduling` is enabled on the main Spring Boot application class so `FleetScheduler` executes automatically.

---

## 7. Key Design Decisions & Assumptions

- **No extra block table**: Active block reasons (`BREAKDOWN`, `IN_SERVICE`, `INSURANCE_EXPIRED`, `NO_DUAL_CONTROL`, `RETIRED`) are derived directly from existing `fleet` tables so we stick strictly to the 8 specified tables while still supporting overlapping blocks (Test 7).
- **Non-dual-control cars**: Can be recorded in the fleet, but `VehicleSaved.bookable` is published as `false` for `CAR` rows where `dualControl = false` so `training` will never assign lessons to them.
- **Retirement check**: Checks `TrainingApi.hasFutureLessons(vehicleId)` (F1) in addition to local `fleet.breakdown`, `fleet.service_record`, and open/future `LESSON`/`TEST_DAY` rows in `fleet.vehicle_usage_log`.
- **Fuel/Cost corrections**: Added `PATCH`/`DELETE` endpoints for fuel logs and `PATCH` for documents (beyond the minimum table) to fulfill Rule 11 and Test 8 ("editing or deleting a cost corrects both").
- **Odometer corrections**: Added `PATCH /api/v1/vehicles/{id}/odometer` (`OWNER` only) to fulfill Rule 12.
- **Concurrent fuel entries**: `VehicleMonthlyCostRepository.addAtomicDelta` uses PostgreSQL `INSERT ... ON CONFLICT (vehicle_id, month) DO UPDATE SET col = col + EXCLUDED.col` with `flushAutomatically = true, clearAutomatically = false` so concurrent transactions both add accurately (Test 9).
- **Seeds**: `V3__fleet.sql` uses fixed UUIDs (`10000000-...-0001..0012` for cars, `20000000-...-0001..0006` for scooters) and `ON CONFLICT (code) DO NOTHING` / `WHERE NOT EXISTS` so it is clean and repeatable.
- **Time zone**: All date boundaries, month buckets, closing time (`20:00`), and cron triggers use `Asia/Kolkata`.
- **File storage**: Only object storage paths (`photo_path`, `file_path`, `bill_path`, `receipt_path`) are stored; no signed URLs or tokens are logged.

---

## 8. Connections to Other Modules

- **Foundation (`shared` / `common`)**: Security (`@PreAuthorize`, `CurrentUser`), `PageResponse`, exceptions, `SettingService` (`close_time`, `breakdown_alert_phone`, `breakdown_alert_email`), `NotificationService` (urgent breakdown & compliance alerts), Spring events.
- **Training (`training`)**: Consumes `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain`; emits `LessonStarted`, `LessonClosed`, `LessonsReassigned`.
- **Finance (`finance`)**: Consumes `BreakdownReported` (daily count) and `VehicleCostRecorded` (creates/adjusts expenses).
- **Learner (`learner`)**: No direct connection; learner names on fines are frozen snapshots copied from `LessonStarted`.

---

## 9. What the Tester Must Verify (Checklist)

Before merging to prod, verify compilation against Foundation and run these Testcontainers PostgreSQL tests (from Prompt 2):

1. **Fine trace hit**: `CAR-03` challan at Monday `10:20 AM` matches usage log `10:00–10:50`, sets `traceStatus = MATCHED`, and copies `lessonNo`, `instructorId/Name`, `learnerId/Name`.
2. **Fine trace miss**: Challan at a time with no covering usage log gives `traceStatus = NOT_FOUND` and returns `nearbyTrips` (`BEFORE` / `AFTER`) without guessing.
3. **Snapshot immutability**: Changing a learner's name later does not alter an existing `fleet.traffic_fine` row.
4. **Idempotent breakdown**: Reporting a breakdown twice for the same vehicle returns the existing open breakdown (including under concurrent requests hitting `uq_breakdown_unresolved_vehicle`).
5. **Evening extension once only**: Running `FleetScheduler.extendUnresolvedBreakdowns()` twice on the same evening extends each unresolved breakdown once only.
6. **Insurance renewal**: Renewing insurance marks the old paper `is_current = false` (kept as history), inserts the new current paper, updates `vehicle.insurance_expires_on` & `next_paper_expiry_on`, clears the reminder, and publishes `VehicleAvailableAgain(sourceRef = "INSURANCE:{vehicleId}")`.
7. **Overlapping blocks**: A vehicle with both an unresolved breakdown and expired insurance does **not** become bookable when only the breakdown is resolved (`hasRemainingBlock = true`, `remainingBlockReason = "INSURANCE_EXPIRED"`, and `INSURANCE:{vehicleId}` block is never removed).
8. **Fuel bill correction**: Updating a fuel bill from `2000` to `1500` lowers `fleet.vehicle_monthly_cost.fuel_cost` and `total_cost` by `500` and publishes `VehicleCostRecorded` with `amountDelta = -500.00`.
9. **Concurrent fuel fills**: Two fuel entries saved simultaneously for the same vehicle/month are both added accurately to `fleet.vehicle_monthly_cost`.
10. **Extra checks**:
    - `V3__fleet.sql` applies cleanly after `V1` and seeds all 18 vehicles + current documents.
    - Hibernate `ddl-auto: validate` passes with zero schema mismatches.
    - `GET /api/v1/vehicles` omits `chassisNo` and `engineNo`; `GET /api/v1/vehicles/{id}` includes them.
    - `INSTRUCTOR` can call `POST /breakdowns` and `POST/GET /vehicles/{id}/fuel` but gets 403 on `/fines`, `/fleet/costs`, `/vehicles/{id}/retire`, and `/vehicles/{id}/odometer`.
    - `STAFF` gets 403 on `GET /fleet/costs`, `POST /vehicles/{id}/retire`, and `PATCH /vehicles/{id}/odometer`.
    - Odometer decrease via fuel/service/manual usage is rejected for non-OWNER; `OWNER` correction with reason succeeds.
    - Stale `version` on PATCH/resolve/confirm/pay returns HTTP `409`.
    - `LessonClosed` without a prior `LessonStarted` does not create a usage log row.
    - Duplicate `challanNo`, `code`, or normalized `registrationNo` returns HTTP `409`.
