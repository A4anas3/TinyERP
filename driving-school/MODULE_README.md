# FirstGear Driving School ERP — Foundation & Learner Module (`driving-school`)

> **Scope built by `agy-1`:**
> - **(A) Foundation (`com.firstgear.shared`, Flyway `V1__foundation.sql`)** — project scaffold, Spring Security JWT/JWKS verification against `auth-service`, `CurrentUser`, settings, notifications + sender job + SSE urgent stream, private file storage with short-lived signed URLs, all 19 shared domain event records, `TrainingApi` + fallback `StubTrainingApi`, standard `PageResponse`/`ErrorResponse`, OpenAPI/Swagger, and all 5 PostgreSQL schemas.
> - **(B) Learner & Licence Module (`com.firstgear.learner`, Flyway `V2__learner.sql`)** — enquiries, follow-ups, trials, idempotent conversion, learners, documents, courses, enrolments with 48-hour one-time signature link + OpenPDF signed form copy, licence cases, RTO tests, daily expiry/eligibility reminders, reviews, and event listeners.
>
> **NOT built here (handled in parallel clones):** `fleet` (`V3`), `training` (`V4`), `finance` (`V5`). Only their empty schemas and shared events are created in `V1` / `com.firstgear.shared.event`.
> **Existing `auth-service/`:** Untouched.

---

## 1. Tech Stack & Configuration

- **Java 21**, **Spring Boot 3.4.13**, **Maven**
- **Dependencies:** `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `spring-boot-starter-security`, `spring-boot-starter-oauth2-resource-server`, `spring-boot-starter-actuator`, `flyway-core`, `flyway-database-postgresql`, `postgresql`, `springdoc-openapi-starter-webmvc-ui:2.8.6`, `openpdf:2.0.3`, `lombok`, plus test starters (`spring-boot-starter-test`, `spring-security-test`, `spring-boot-testcontainers`, `testcontainers:junit-jupiter`, `testcontainers:postgresql`).
- **Default port:** `8082` (`SERVER_PORT`)
- **Database:** PostgreSQL, `ddl-auto: validate`, Flyway enabled across schemas `common,learner,fleet,training,finance`.
- **Business timezone:** `Asia/Kolkata` (Hibernate JDBC timezone, Hikari session init SQL, Jackson, `BusinessTime`, and scheduler cron).

### Key Environment Variables (`application.yml`)

| Variable | Default | Purpose |
|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/driving_school` | PostgreSQL JDBC URL |
| `DB_USERNAME` / `DB_PASSWORD` | `postgres` / `postgres` | DB credentials |
| `AUTH_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | RS256 JWKS endpoint on `auth-service` |
| `AUTH_ISSUER` | `http://localhost:8081` | Expected JWT `iss` claim |
| `AUTH_AUDIENCE` | *(blank — optional)* | Enforced only when non-blank (since `auth-service` does not emit `aud` by default) |
| `AUTH_ROLE_CLAIM_PATH` | `roles` | Dot-delimited claim path (e.g. `roles` for `auth-service` or `app_metadata.role` for Supabase-style tokens). `user_metadata.*` is explicitly rejected. |
| `AUTH_HMAC_SECRET` | *(blank)* | Optional HS256 fallback if `jwks-uri` is intentionally left blank in local/test runs |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed CORS origin |
| `STORAGE_ROOT_DIR` | `./data/private-storage` | Local private storage directory (not web-served) |
| `STORAGE_SIGNING_SECRET` | *(dev placeholder)* | HMAC-SHA256 signing key for short-lived upload/download links |
| `LICENCE_REMINDER_CRON` | `0 0 8 * * *` | Daily reminder job schedule (`Asia/Kolkata`) |

### Security Model

- Stateless OAuth2 Resource Server verifying RS256 signature via JWKS, issuer, optional audience, expiry, and requiring at least one valid application role (`OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`, `PARENT`).
- Tokens without any valid application role are rejected by `JwtAudienceAndRoleValidator` (`401`) and `CurrentUserProvider` (`403`).
- `CurrentUser` exposes `authUserId` (`sub`), lowercased `email`, primary `role`, and full `roles` set.
- Public (unauthenticated) endpoints:
  - `/actuator/health/**`, `/actuator/info`
  - `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`
  - `/api/v1/enrolment-forms/**` (48-hour SHA-256 hashed single-use token)
  - `/api/v1/shared-reports/**` (reserved for finance module)
  - `/api/v1/files/content/**` (HMAC-SHA256 signed expiring URLs)
- No user, password, login, or signup tables exist.

---

## 2. Database Schema & Migrations

### `V1__foundation.sql`

- Extensions: `pgcrypto`, `pg_trgm`
- Schemas created: `common`, `learner`, `fleet`, `training`, `finance`
- Tables:
  - **`common.setting`**: `id`, `setting_key` (unique), `setting_value`, `description`, base audit/version columns.
    - Seeded keys (23): `open_time` (`06:00`), `close_time` (`20:00`), `late_cancel_hours` (`3`), `ll_wait_days` (`30`), `ll_valid_months` (`6`), `extra_lesson_price` (`450`), `slot_step_minutes` (`15`), `pickup_buffer_before_min` (`15`), `pickup_buffer_after_min` (`0`), `trial_fee` (`0`), `ll_check_mode` (`WARN`), `gst_rate_percent` (`18`), `price_includes_gst` (`true`), `retest_gap_days` (`7`), `mock_question_count` (`15`), `mock_pass_percent` (`60`), `mock_ready_percent` (`80`), `mock_ready_attempts` (`3`), `school_name` (blank), `school_address` (blank), `school_gstin` (blank), `breakdown_alert_phone` (blank), `breakdown_alert_email` (blank).
  - **`common.notification`**: `id`, `channel` (`IN_APP`/`SMS`/`WHATSAPP`/`EMAIL`), `recipient_role`, `recipient_name`, `recipient_phone`, `recipient_email`, `template_code`, `title`, `body`, `priority` (`NORMAL`/`URGENT`), `ref_type`, `ref_id`, `dedupe_key` (unique), `scheduled_for`, `status` (`PENDING`/`SENT`/`FAILED`/`CANCELLED`), `attempts`, `last_error`, `sent_at`, `read_at`, base columns.
    - Indexes: `(status, scheduled_for)`, `(recipient_email, read_at)`.

### `V2__learner.sql`

- Sequences: `learner.enquiry_no_seq`, `learner.learner_no_seq`, `learner.enrolment_no_seq`
- Tables (zero cross-schema foreign keys; FKs only within `learner`; zero JPA relationship annotations):
  1. **`learner.course`** — seeded with `TWO_WHEELER` (`3500`, 10×30m, road signs), `CAR_LEARNER` (`7500`, 20×45m, 4 sim, pick-up, theory), `CAR_LICENCE` (`10500`, 20×45m, 4 sim, pick-up, theory, licence help, test car, `licence_service_amount=3000`), `REFRESHER` (`700` per lesson, 60m).
  2. **`learner.enquiry`** — full enquiry + trial copy + follow-up state. Indexes: `phone`, `full_name` (GIN trigram), `(status, next_follow_up_at)`.
  3. **`learner.enquiry_follow_up`** — FK → `learner.enquiry`. Index: `(enquiry_id, done_at DESC)`.
  4. **`learner.learner`** — denormalised single-table view for staff lists/dashboards. Unique partial index on `lower(email)` where not null. Indexes: `phone`, `email`, `parent_email`, `full_name` (GIN trigram), `(status, licence_stage)`.
  5. **`learner.learner_document`** — FK → `learner.learner`. Stores `id_last_four` (max 4 chars) and private `file_path`. Index: `(learner_id, doc_type)`.
  6. **`learner.enrolment`** — FK → `learner.learner`. Frozen pricing/course snapshots, signature metadata, `form_token_hash` (SHA-256 only, unique partial index), `form_token_expires_at`, `form_token_used_at`. Index: `(learner_id, created_at DESC)`.
  7. **`learner.licence_case`** — FK → `learner.learner`. Unique `(learner_id, vehicle_type)`. Indexes: `stage`, `ll_expires_on`, `dl_eligible_on`.
  8. **`learner.rto_test`** — FK → `learner.licence_case`. Indexes: `slot_at`, `(learner_id, test_type)`.
  9. **`learner.licence_stage_log`** — FK → `learner.licence_case`. Index: `(licence_case_id, created_at DESC)`.
  10. **`learner.review`** — learner feedback, `next_course_code` offer tracking, and `follow_up_enquiry_id` link (V8).

### `V8__learner_fixes.sql` (WP2)

- Adds `has_learner_licence`, `preferred_days`, `preferred_time_from`, `preferred_time_to` to `learner.learner` (L2, E2).
- Adds `suggested_retest_on` to `learner.rto_test` (L18).
- Adds `follow_up_enquiry_id` to `learner.review` (L22).
- Creates `learner.government_fee` with unique `request_key` and `source_ref` for idempotent government fee submission and history listing (L23, L31).
- Adds GIN trigram indexes on `lower(full_name)` and `phone` for `learner.enquiry` and `learner.learner` (DB5).
- Adds partial unique indexes `uq_enrolment_open_learner_course` (non-`REFRESHER`) and `uq_rto_test_open_case_type` (`BOOKED`) (DB6, L28).

---

## 3. REST Endpoints (Base path `/api/v1`)

### Foundation

| Method & Path | Role | Description |
|---|---|---|
| `GET /settings`, `GET /settings/{key}`, `PATCH /settings/{key}` | `OWNER` | List/read/update settings (optimistic version check) |
| `GET /notifications?unreadOnly=` | Authenticated | Paginated notifications for caller (email or role) |
| `POST /notifications/{id}/read` | Owner / Recipient | Mark notification read |
| `GET /notifications/stream` | `OWNER`, `STAFF` | SSE stream pushing `URGENT` `IN_APP` alerts |
| `POST /files/upload-url` | Authenticated | Short-lived signed PUT URL (JPG/PNG/PDF, ≤10 MB) |
| `GET /files/download-url?filePath=` | `OWNER`, `STAFF` | Short-lived signed GET URL |
| `PUT /files/content/{token}`, `GET /files/content/{token}` | Signed token | Upload/download file bytes from private storage |
| `GET /health/me` | Authenticated | Returns resolved `CurrentUser` |
| `POST /samples/validate` | Authenticated | Sample DTO validation endpoint |

### Learner & Licence

| Method & Path | Role | Description |
|---|---|---|
| `GET /courses?activeOnly=` | All authenticated | List courses |
| `POST /courses`, `PATCH /courses/{id}` | `OWNER` | Create / update course (version-checked) |
| `POST /enquiries`, `GET /enquiries?status=&q=&followUpDue=` | `OWNER`, `STAFF` | Create (publishes `EnquiryCreated`) / list with today+overdue follow-up filter (escaped LIKE wildcards, typed null filters) |
| `GET /enquiries/{id}`, `PATCH /enquiries/{id}` | `OWNER`, `STAFF` | Detail (with follow-ups) / partial PATCH update (only non-null fields changed) |
| `POST /enquiries/{id}/follow-ups` | `OWNER`, `STAFF` | Add follow-up (`nextFollowUpAt` required for open enquiries) |
| `POST /enquiries/{id}/trial`, `POST /enquiries/{id}/trial/cancel` | `OWNER`, `STAFF` | Book / cancel trial via `TrainingApi` |
| `POST /enquiries/{id}/convert` | `OWNER`, `STAFF` | Idempotent convert (optional email on convert, copies parent only for father/mother/guardian, preserves preferences); publishes `EnquiryConverted` |
| `POST /enquiries/{id}/lost`, `POST /enquiries/{id}/reopen` | `OWNER`, `STAFF` | Mark lost & cancel trial if booked / reopen lost enquiry back to `CONTACTED` |
| `GET /staff/today` | `OWNER`, `STAFF` | Staff today view: follow-ups due, upcoming tests (7d), tests without car, licences expiring (30d), documents pending verification |
| `GET /search?q=` | `OWNER`, `STAFF` | Unified duplicate-prevention search across learners & enquiries (LIKE wildcards escaped) |
| `GET /learners?status=&licenceStage=&q=` | `OWNER`, `STAFF` | Single-table summary list (`learner.learner`) including `canLogin` flag |
| `GET /learners/{id}`, `PATCH /learners/{id}` | `OWNER`, `STAFF` | Detail (includes `canLogin`) / partial PATCH (including DOB correction with min-age check; syncs live copies on `licence_case` & booked `rto_test`, leaves `enrolment` snapshots untouched) |
| `GET /learners/{id}/history` | `OWNER`, `STAFF` | Full learner history (enrolments, cases, stage logs, tests, reviews) |
| `GET /me/learner` | `LEARNER` | Self-view matched by email (records `auth_user_id` on first login; uses `MyRtoTestResponse` without staff notes) |
| `GET /me/children` | `PARENT` | Read-only child summary matched by `parent_email` (requires `parent_can_view=true`; includes next test date & mock readiness; no ID docs) |
| `POST /learners/{id}/documents`, `GET /learners/{id}/documents` | `OWNER`, `STAFF`, `LEARNER` (own) | Add (validates `learner-docs/` category, prevents duplicate attachment, calls `FileStorageService.claimUpload`) / list docs (returns signed URL, never stored `file_path`) |
| `POST /documents/{id}/verify`, `POST /documents/{id}/reject` | `OWNER`, `STAFF` | Verify / reject; recomputes `documents_complete` and moves `DOCS_PENDING` → `DOCS_COLLECTED` |
| `GET /enrolments?status=&learnerId=&courseCode=&q=`, `GET /enrolments/{id}` | `OWNER`, `STAFF` | List / detail enrolments |
| `POST /enrolments` | `OWNER`, `STAFF` | Create enrolment (age check, duplicate open non-Refresher guard, Refresher DL check & `lessonsCount × price`, creates `licence_case` if non-Refresher) |
| `POST /enrolments/{id}/send-form` | `OWNER`, `STAFF` | Issues 48-hour one-time signature link (stores SHA-256 hash only) |
| `POST /enrolments/{id}/activate` | `OWNER`, `STAFF` | Explicit activation guard (refuses unsigned or duplicate open enrolments) |
| `POST /enrolments/{id}/cancel` | `OWNER`, `STAFF` | Cancel enrolment, close open licence case & cancel booked tests, drop learner if no open enrolment remains, publish `EnrolmentCancelled` when active |
| `GET /enrolment-forms/{token}`, `POST /enrolment-forms/{token}` | Public (token) | Read & sign form (validates size + PNG/JPEG magic bytes, cleans up files on rollback, returns minimal `SignedFormConfirmationResponse`) |
| `GET /licence-cases?stage=&expiringInDays=`, `GET /licence-cases/{id}`, `PATCH /licence-cases/{id}` | `OWNER`, `STAFF` | List / detail / update (enforces allowed stage transitions, rejects future issue dates & expiry < issue date, publishes `LearnerLicenceChanged`) |
| `POST /licence-cases/{id}/tests` | `OWNER`, `STAFF` | Book LL or DL test (future slot, docs complete for LL, stage allowed, eligibility/expiry bounds, calls `TrainingApi.reserveTestCar` without catching inside tx) |
| `POST /licence-cases/{id}/government-fees`, `GET /licence-cases/{id}/government-fees` | `OWNER`, `STAFF` | Idempotent by `requestKey` (`409` on mismatch), records `learner.government_fee`, emits `GovernmentFeeAdded` |
| `GET /rto-tests?status=&testType=&licenceCaseId=&fromDate=&toDate=` | `OWNER`, `STAFF` | Paged RTO tests list |
| `POST /rto-tests/{id}/result` | `OWNER`, `STAFF` | Records result (refuses outcomes before `slot_at`; LL PASS requires `llNumber`/`llIssuedOn` and sets `LL_ISSUED`; DL FAIL/ABSENT persists `suggested_retest_on` and returns `extraLessonsPath`) |
| `POST /me/reviews/{id}` | `LEARNER` | Submit rating/comment (editable within 24h); accepting next-course offer creates an enquiry & notifies staff once |

---

## 4. Events (`com.firstgear.shared.event`)

All 19 event records from Prompt 0 are defined in `com.firstgear.shared.event` and carry full display fields for same-transaction `@EventListener` handling:

- **Published by `learner`:** `EnquiryCreated`, `EnquiryConverted`, `EnrolmentActivated`, `EnrolmentCancelled`, `LearnerContactChanged`, `LearnerLicenceChanged`, `GovernmentFeeAdded`, `RtoTestResultRecorded`
- **Listened to by `learner` (`LearnerEventListener`):** `TrialUpdated`, `LessonClosed`, `MockReadinessChanged`, `LearnerBalanceChanged`
- **Defined for sibling modules:** `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain`, `BreakdownReported`, `VehicleCostRecorded` (fleet → training/finance); `LessonStarted`, `LessonsReassigned` (training → fleet)

### How Other Modules Connect

- **`fleet` (V3):** Publish `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain`, `BreakdownReported`, `VehicleCostRecorded`. Listen to `LessonStarted`, `LessonClosed`, `LessonsReassigned`. Use `BaseEntity`, `SettingService`, `NotificationService`, `FileStorageService`, `PageResponse`, `ErrorResponse`.
- **`training` (V4):** Implement `com.firstgear.shared.api.TrainingApi` (automatically replaces `@Fallback StubTrainingApi`). Listen to `EnrolmentActivated`, `EnrolmentCancelled`, `LearnerContactChanged`, `LearnerLicenceChanged`, `VehicleSaved`, `VehicleUnavailable`, `VehicleAvailableAgain`. Publish `TrialUpdated`, `LessonStarted`, `LessonClosed`, `LessonsReassigned`, `MockReadinessChanged`.
- **`finance` (V5):** Listen to `EnquiryCreated`, `EnquiryConverted`, `EnrolmentActivated`, `EnrolmentCancelled`, `LearnerContactChanged`, `GovernmentFeeAdded`, `RtoTestResultRecorded`, `BreakdownReported`, `VehicleCostRecorded`, `LessonClosed`. Publish `LearnerBalanceChanged`.

---

## 5. Complete File Inventory

### Build & Config
- `pom.xml`
- `src/main/resources/application.yml`
- `src/main/resources/application-dev.yml`
- `src/main/resources/db/migration/V1__foundation.sql`
- `src/main/resources/db/migration/V2__learner.sql`
- `src/main/java/com/firstgear/FirstGearApplication.java`

### `com.firstgear.shared`
- **api:** `TrainingApi.java`, `StubTrainingApi.java` (`@Fallback`)
- **config:** `ClockConfig.java`, `JwtProperties.java`, `OpenApiConfig.java`, `SecurityConfig.java`, `StorageProperties.java`
- **controller:** `FileController.java`, `FoundationSampleController.java`, `NotificationController.java`, `SettingController.java`
- **dto/request:** `SampleValidationRequest.java`, `SignedUploadRequest.java`, `UpdateSettingRequest.java`
- **dto/response:** `ErrorResponse.java`, `NotificationResponse.java`, `PageResponse.java`, `SettingResponse.java`, `SignedUrlResponse.java`
- **entity:** `AppRole.java`, `BaseEntity.java`, `Notification.java`, `NotificationChannel.java`, `NotificationPriority.java`, `NotificationStatus.java`, `Setting.java`
- **event:** `BreakdownReported.java`, `EnquiryConverted.java`, `EnquiryCreated.java`, `EnrolmentActivated.java`, `EnrolmentCancelled.java`, `GovernmentFeeAdded.java`, `LearnerBalanceChanged.java`, `LearnerContactChanged.java`, `LearnerLicenceChanged.java`, `LessonClosed.java`, `LessonStarted.java`, `LessonsReassigned.java`, `MockReadinessChanged.java`, `RtoTestResultRecorded.java`, `TrialUpdated.java`, `VehicleAvailableAgain.java`, `VehicleCostRecorded.java`, `VehicleSaved.java`, `VehicleUnavailable.java`
- **exception:** `AppException.java`, `BadRequestException.java`, `ConflictException.java`, `FeatureNotAvailableException.java`, `ForbiddenException.java`, `GlobalExceptionHandler.java`, `ResourceNotFoundException.java`, `UnauthorizedException.java`
- **mapper:** `NotificationMapper.java`, `SettingMapper.java`
- **repository:** `NotificationRepository.java`, `SettingRepository.java`
- **security:** `AppJwtAuthenticationConverter.java`, `CurrentUser.java`, `CurrentUserProvider.java`, `JwtAudienceAndRoleValidator.java`, `RestAccessDeniedHandler.java`, `RestAuthenticationEntryPoint.java`
- **service:** `FileStorageService.java`, `LocalPrivateFileStorageService.java`, `LogOnlyMessageSender.java`, `MessageSender.java`, `NotificationSenderJob.java`, `NotificationService.java`, `NotificationSseService.java`, `SettingService.java`
- **util:** `BusinessTime.java`, `TokenHashUtil.java`, `TraceIdFilter.java`

### `com.firstgear.learner`
- **controller:** `CourseController.java`, `EnquiryController.java`, `EnrolmentController.java`, `EnrolmentFormPublicController.java`, `LearnerController.java`, `LearnerDocumentController.java`, `LicenceCaseController.java`, `ReviewController.java`, `RtoTestController.java`, `SearchController.java`
- **dto/request:** `AddDocumentRequest.java`, `AddFollowUpRequest.java`, `AddGovernmentFeeRequest.java`, `BookRtoTestRequest.java`, `BookTrialRequest.java`, `CancelEnrolmentRequest.java`, `ConvertEnquiryRequest.java`, `CreateCourseRequest.java`, `CreateEnquiryRequest.java`, `CreateEnrolmentRequest.java`, `MarkEnquiryLostRequest.java`, `RecordTestResultRequest.java`, `RejectDocumentRequest.java`, `SignFormRequest.java`, `SubmitReviewRequest.java`, `UpdateCourseRequest.java`, `UpdateEnquiryRequest.java`, `UpdateLearnerRequest.java`, `UpdateLicenceCaseRequest.java`
- **dto/response:** `ChildSummaryResponse.java`, `CourseResponse.java`, `DocumentResponse.java`, `EnquiryDetailResponse.java`, `EnquirySummaryResponse.java`, `EnrolmentFormLinkResponse.java`, `EnrolmentFormResponse.java`, `EnrolmentResponse.java`, `FollowUpResponse.java`, `GovernmentFeeSubmittedResponse.java`, `LearnerDetailResponse.java`, `LearnerHistoryResponse.java`, `LearnerSummaryResponse.java`, `LicenceCaseResponse.java`, `LicenceStageLogResponse.java`, `MyLearnerResponse.java`, `ReviewResponse.java`, `RtoTestResponse.java`, `SearchResultResponse.java`
- **entity:** `Course.java`, `DocumentStatus.java`, `DocumentType.java`, `Enquiry.java`, `EnquiryFollowUp.java`, `EnquirySource.java`, `EnquiryStatus.java`, `Enrolment.java`, `EnrolmentStatus.java`, `FollowUpChannel.java`, `Learner.java`, `LearnerDocument.java`, `LearnerStatus.java`, `LicenceCase.java`, `LicenceHandledBy.java`, `LicenceStage.java`, `LicenceStageLog.java`, `PricingType.java`, `Review.java`, `ReviewOfferStatus.java`, `RtoTest.java`, `RtoTestStatus.java`, `RtoTestType.java`, `VehicleType.java`
- **listener:** `LearnerEventListener.java`
- **mapper:** `CourseMapper.java`, `EnquiryMapper.java`, `EnrolmentMapper.java`, `LearnerDocumentMapper.java`, `LearnerMapper.java`, `LicenceCaseMapper.java`, `ReviewMapper.java`, `RtoTestMapper.java`
- **repository:** `CourseRepository.java`, `EnquiryFollowUpRepository.java`, `EnquiryRepository.java`, `EnrolmentRepository.java`, `LearnerDocumentRepository.java`, `LearnerNumberGenerator.java`, `LearnerRepository.java`, `LicenceCaseRepository.java`, `LicenceStageLogRepository.java`, `ReviewRepository.java`, `RtoTestRepository.java`
- **service:** `CourseService.java`, `EnquiryService.java`, `EnrolmentPdfService.java`, `EnrolmentService.java`, `LearnerDocumentService.java`, `LearnerService.java`, `LicenceCaseService.java`, `LicenceReminderJob.java`, `ReviewService.java`, `RtoTestService.java`, `SearchService.java`

---

## 6. Assumptions Made

1. **Spring Boot version:** Used `3.4.5` (with Spring Framework 6.2 `@Fallback`) for broad compatibility with `springdoc-openapi:2.8.6`, Lombok, Jackson 2, and Testcontainers, rather than `4.2.1` used by `auth-service`.
2. **JWT claims from `auth-service`:** `auth-service` emits `roles` (array of strings) and does not emit `aud`, so `AUTH_ROLE_CLAIM_PATH` defaults to `roles` and `AUTH_AUDIENCE` is optional (enforced only when non-blank). Nested paths like `app_metadata.role` also work; `user_metadata.*` is blocked.
3. **One-time signature form tokens:** Added `form_token_hash`, `form_token_expires_at`, and `form_token_used_at` columns to `learner.enrolment` so raw tokens are never stored in the database or logged.
4. **Required base documents for `documents_complete`:** `ID_PROOF`, `ADDRESS_PROOF`, `AGE_PROOF`, and `PHOTO` must all be `VERIFIED` to flip `documents_complete = true` and advance `DOCS_PENDING` → `DOCS_COLLECTED`.
5. **Second-course activation:** Activating a new enrolment resets `lessons_total = lessons_count`, `lessons_used = 0`, `lessons_remaining = lessons_count` on `learner.learner` so a second course starts with a fresh count while reusing existing learner row and documents.
6. **File storage:** Implemented `LocalPrivateFileStorageService` with HMAC-signed expiring PUT/GET URLs so local development works without external cloud credentials; swap with an S3/GCS implementation for production.
7. **Government fee records:** Stored in `learner.government_fee` (V8) with unique `request_key` for idempotency and history, and emitted via `GovernmentFeeAdded` with `sourceRef = GOV_FEE:{licenceCaseId}:{feeId}` for finance.
8. **Course update endpoint:** Exposed as `PATCH /api/v1/courses/{id}` (RESTful standard with `version` optimistic locking).
9. **Test-car reservation failure:** `TrainingApi.reserveTestCar` returns `ReservedTestCarResult(held=false, reason=...)` without throwing when no car is free. `RtoTestService.bookTest` saves the test, enqueues an `URGENT` `IN_APP` alert for `STAFF`, and returns a warning message in `RtoTestResponse.warning` without catching exceptions inside the transaction.
10. **PDF copy:** Generated using OpenPDF (`EnrolmentPdfService`) and persisted via `FileStorageService`. Orphaned signature/PDF files are deleted on DB rollback via `TransactionSynchronization`.
11. **Logging safety:** `LogOnlyMessageSender` never logs ID numbers, tokens, or signed file URLs.
12. **WP2 verification:** Automated integration tests live in `src/test/java/com/firstgear/learner/` (Testcontainers PostgreSQL 18).

---

## 7. What the Tester Must Verify

### Foundation (Prompt 0)
1. App starts on an empty PostgreSQL database; Flyway runs `V1` and `V2` cleanly, creates all 5 schemas, seeds 23 settings and 4 courses, and passes Hibernate `ddl-auto: validate`.
2. Valid RS256 token from `auth-service` accesses `GET /api/v1/health/me`; expired, tampered, wrong-issuer, or role-less token returns `401`.
3. Configuring `AUTH_ROLE_CLAIM_PATH=user_metadata.role` fails fast at startup.
4. Saving two `common.notification` rows with the same `dedupe_key` is rejected at the DB level (and `NotificationService.enqueue` skips duplicates cleanly).
5. Swagger UI opens at `/swagger-ui.html` and accepts a Bearer token.
6. `POST /api/v1/samples/validate` with invalid fields returns `ErrorResponse` (`code`, `message`, `fieldErrors`, `traceId`).
7. `GET /api/v1/settings` succeeds for `OWNER`, returns `403` for `STAFF`.
8. Notification sender job dispatches `URGENT` before `NORMAL`, retries up to 3 times, and pushes `URGENT` `IN_APP` events to `/api/v1/notifications/stream`.

### Learner & Licence (Prompt 1)
1. Converting an enquiry copies all fields; converting again returns the exact same learner and does not emit a second `EnquiryConverted`. `EnquiryConverted.enquiryCreatedOn` equals the enquiry's creation date in `Asia/Kolkata`.
2. Learner 1 day short of 18 is rejected (`400 MIN_AGE_NOT_MET`); learner on their 18th birthday is accepted.
3. Refresher enrolment without a `DRIVING_LICENCE` document or without positive `lessonsCount` is rejected; with both, `listPrice = lessonsCount × 700`.
4. Licence issued `2027-01-01` computes `dlEligibleOn = 2027-01-31` and `llExpiresOn = 2027-07-01`. Driving test on `2027-01-30` is rejected (`TEST_TOO_EARLY`), `2027-01-31` is accepted, `2027-07-02` is rejected (`LL_EXPIRED_FOR_TEST`).
5. Calling `POST /enrolments/{id}/activate` without signature returns `400 SIGNATURE_REQUIRED`. Reusing a signed or expired token returns `409`. Signing saves signature, timestamp, IP, generates PDF, activates enrolment, and emits `EnrolmentActivated`.
6. Updating a learner's phone updates `licence_case` and `BOOKED` `rto_test` rows, publishes `LearnerContactChanged`, and does **not** alter historical `enrolment` rows.
7. Running `LicenceReminderJob.runForDate(...)` twice on the same day creates each reminder only once (60/30/15/7/1 days before expiry + `dl_eligible_on` reminder), and transitions past-expiry cases to `LL_EXPIRED`.
8. Learner A requesting `GET /learners/{learnerB}/documents` gets `403`. Parent with `parent_can_view=false` calling `GET /me/children` gets `403`.
9. Second course for the same learner reuses existing learner row, verified documents, and resets lesson counters on activation.
10. Verify `STAFF` cannot access `POST/PATCH /courses` or `/settings`; `OWNER` can.
