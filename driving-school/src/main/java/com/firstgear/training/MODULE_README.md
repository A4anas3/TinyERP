# Training Module (`com.firstgear.training`)

Schema: `training` (migrations `V4__training.sql` for schedule & operator calls; `V11__training_progress.sql` reserved for WP6 progress).

## WP5: Schedule & Operator Calls (`com.firstgear.training.schedule`)

### Responsibilities
- **Instructors, shifts, leave, and pay rates**: rates live in a separate `training.instructor_rate` table and are readable/writable strictly by `OWNER`. Staff see only `hasRate`.
- **Vehicles & blocks**: live copy `training.bookable_vehicle` kept fresh by `VehicleSaved` (ignores stale events; cars require dual control; RETIRED vehicles are unbookable). Blocks tracked in `training.vehicle_block` (unique per `vehicle_id + source_ref`).
- **Lesson packages**: created idempotently from `EnrolmentActivated` (plus `POST /api/v1/packages` OWNER backfill for E4). Tracks `lessons_total`, `lessons_used`, `lessons_booked`, preferences, usual instructor/car, and learner licence copies.
- **No double booking**: enforced by PostgreSQL `EXCLUDE USING gist` constraints (`btree_gist`) on `training.lesson` for instructor, vehicle, and learner, plus `training.calendar_hold` for non-lesson holds. All mutating paths take sorted `PESSIMISTIC_WRITE` locks in order: instructors → vehicles → learner packages → lessons → call tasks.
- **Slot finding & ranking**: constant-query in-memory calculator (`SlotFinder`) supporting up to 7 days, respecting open hours, closed dates, shifts, leave, blocks, holds, daily limit, pick-up buffers, and woman-instructor requests. Ranks by usual instructor (+50), taught before (+20), usual car (+20), no 1–29 min hole (+15).
- **Booking & day-of-lesson flow**: `BookingService` runs outside a transaction so `BookingTx` (`REQUIRES_NEW`) clashes cleanly return 409 `SLOT_TAKEN` with 5 alternative IST slots. Supports double-click protection, extra charges, late cancel/move (3h rule, exact 3h is free), waiving, give-back, EXTRA→PACKAGE promotion, start, close (`COMPLETED` or `STOPPED`), and no-show.
- **Sick instructor & broken car**: leave/block immediately detaches `BOOKED` lessons (never `IN_PROGRESS`) to `NEEDS_REASSIGNMENT`, then `AfterCommitListener` attempts replacement per lesson in its own `REQUIRES_NEW` transaction. For `BREAKDOWN:` refs, `LessonsReassigned` always emits cumulative totals.
- **Operator calls**: `training.call_task` (one open task per lesson) and append-only `training.call_log` (`request_key` idempotency). `POST /api/v1/call-tasks/next` uses `FOR UPDATE SKIP LOCKED` with a 10-minute claim. Supports all 9 outcomes (`CONFIRMED`, `NO_ANSWER`, `BUSY`, `SWITCHED_OFF`, `WRONG_NUMBER`, `CALLBACK`, `UNDECIDED`, `RESCHEDULED`, `CANCELLED`).
- **Cross-module implementations**:
  - `TrainingApiImpl` replaces `StubTrainingApi` (`bookTrial`, `cancelTrial`, `reserveTestCar`, `releaseTestCar`, `hasFutureLessons`). `reserveTestCar`, `cancelTrial`, and `releaseTestCar` never throw.
  - `LessonQueryImpl` replaces `StubLessonQuery` (`findLesson`, `currentInstructor`, `findActivePackage`).
  - `CalendarHoldService` manages `training.calendar_hold` (ready to implement `CalendarHolds` once added to `training.api`).

### Events
- **Listens**: `EnrolmentActivated`, `EnrolmentCancelled`, `LearnerContactChanged`, `LearnerLicenceChanged`, `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain`.
- **Publishes**: `LessonStarted`, `LessonClosed`, `LessonsReassigned`, `TrialUpdated`.

### Jobs (IST)
- `DayBeforeJob`: hourly 08:00–20:00 — resets stale confirmations and sends `LESSON_REMINDER`.
- `CallTaskJob`: every 15 min — creates `NEXT_DAY_CONFIRM` tasks and sends 18:00 `LESSON_UNCONFIRMED` reminders; hourly overdue staff alert.
- `OpenLessonJob`: every 15 min — alerts about unclosed lessons (30+ min past end) and closes past-lesson call tasks.
- `ReassignRetryJob`: every 5 min — retries `NEEDS_REASSIGNMENT` lessons in the next 48h (up to 12 tries).
- `NightlyJob`: 01:00 — marks finished packages as `COMPLETED`.

### Pending Frozen Contract Additions (Coordinator)
See `03_Training_Module.md` section 2:
1. `LessonQuery.findPackagesByLearnerEmail` & `findPackagesByParentEmail` (already implemented as methods on `LessonQueryImpl`).
2. `training.api.CalendarHolds` interface (already implemented by `CalendarHoldService`).
3. `TrainingApi.findActiveInstructor(String email)` (already implemented as a method on `TrainingApiImpl`).
4. `EnrolmentActivated.parentName` / `parentPhone` (currently filled via `LearnerContactChanged` or `POST /packages`).
5. `shared.event.TestCarChanged` event (hooked comment in `ReassignmentService`).
