# Finance and Reports Module (`com.firstgear.finance`)

Complete backend implementation of **Prompt 4: Finance and Reports module** for **FirstGear Driving School, Pune**, inside the `finance` PostgreSQL schema (`V5__finance.sql`).

> **Status:** Updated by WP4 (all WP4 flaws fixed and covered by integration tests in `src/test/java/com/firstgear/finance/`).

---

## 1. What Was Built

- **GST Billing & Numbering:** Sequential gapless invoice (`FG/YYYY-YY/XXXX`), receipt (`RCP/YYYY-YY/XXXX`), and credit note (`CN/YYYY-YY/XXXX`) numbering per Indian financial year (April–March) with `PESSIMISTIC_WRITE` row locking in `finance.number_series`. Exact paise-level GST calculation (inclusive or exclusive via `common.setting`), computed **once** on the taxable bill total and allocated across lines with the last line taking rounding remainders (M1, M2, M32). For ₹10,500 inclusive @ 18%: taxable **8,898.31**, GST **1,601.69** (CGST **800.85**, SGST **800.84**). Separate `LICENCE_SERVICE` and `COURSE_FEE` / `REFRESHER` lines (discounts deducted from course fee first, then licence service — M3). A 100% discount (₹0 bill) is marked `PAID` immediately (M30). Separate non-GST `GOVERNMENT_FEE` lines never counted as school income. Extra-lesson and government-fee bills use today's IST date with the lesson/payment date in the line description (M27). Cancelled invoices can be reissued with a new number and `replaces_invoice_id` link (M4, DB4).
- **Instalments, Payments & Settlement:** Default 50/50 split on enrolment (`On joining`, `Before test`), editable before first payment. Part payments allowed; overpayment rejected; oldest instalment settled first. Payments lock the invoice **before** checking idempotency (M21), reject reusing `requestKey` for a different bill/amount/type with 409 `REQUEST_KEY_CONFLICT` (M25), refuse future `paidAt` (400), and limit STAFF backdating to 7 days (403) while OWNER may record any past date (M26). Refunds are always new `REFUND` rows (OWNER only); payments are never deleted. Cancelled courses can be settled via `POST /api/v1/accounts/{learnerId}/settle` (OWNER), which issues a credit note for the unpaid balance, cancels open instalments, sets due to 0, and clears `needs_settlement` (M24, M11).
- **Learner Accounts & Dues:** Denormalized single-table `finance.learner_account` answering "who owes us?" (`GET /api/v1/dues`), learner self-service (`GET /api/v1/me/account`), and parent read-only view gated by `parent_can_view` (`GET /api/v1/me/children/{learnerId}/account`). Publishes `LearnerBalanceChanged` on every invoice issue, cancel, reissue, payment, refund, or settlement. Contact updates copy cleared/empty emails as `NULL` so old emails immediately lose access; `lower(learner_email)` is uniquely indexed (M23). Overdue amounts are recalculated nightly at **00:10 IST** in one SQL update (M8).
- **Expenses:** Manual staff expense CRUD (`POST/GET/PATCH /api/v1/expenses`) with optimistic locking (`version`), automatic `SALARY` expense creation when payroll is paid, and idempotent upsert/correction from Fleet's `VehicleCostRecorded` event using `source_ref`. `SALARY` expenses are hidden from STAFF in queries and blocked with 403 on create/update (M5). Any expense carrying a `source_ref` (Fleet or Payroll) is refused on edit with 409 for everyone (M12). `vehicleCode` is required when `vehicleId` is provided (M17).
- **Instructor Teaching Entries & Payroll:** `LessonClosed` is deduplicated in `finance.processed_lesson` so repeated events never double-count daily lesson stats (M33), creates an immutable-rate snapshot row in `finance.teaching_entry` (`minutes / 60 * hourly_rate`), and skips invoice creation for free trial lessons (`learnerId == null` or charge 0 — M15, Decision 3). OWNER generates monthly `DRAFT` payrolls including **all unpaid entries up to month end** (M6), applies adjustments (note required), approves (**linking `teaching_entry.payroll_id` on approval so late lessons wait for next month** — M7), and marks paid (creating a `SALARY` expense). Accepts `YYYY-MM` and `YYYY-MM-DD` for `month` (M18). Instructors see only their own hours/pay via `GET /api/v1/me/earnings?month=`.
- **Dashboard, Reports & Sharing:** Single-call OWNER dashboard (`GET /api/v1/dashboard`) with zero cross-table joins, clearly separating **billed ("earned")** and **received ("cash in")**. Reports (`GET /api/v1/reports/{type}?from=&to=&format=`) support `json`, `csv`, `xlsx`, and `pdf`. Owner `PAYROLL` and `DUES` reports include instructor/learner names; shared report snapshots omit row details for PII-bearing types (M20). `GET /api/v1/report-shares` lists shares without token hashes (M19). `POST /api/v1/reports/reconcile?days=35` lets OWNER trigger reconciliation manually (M34).
- **Atomic Summaries, Nightly Reconciliation & Reminders:** `daily_summary` and `daily_course_summary` update atomically in the originating transaction (`INSERT ... ON CONFLICT DO UPDATE`). `REFRESHER` enrolments are counted as enrolments in `daily_course_summary` and `INCOME_BY_COURSE` (M16). `CommonIntegrationService` delegates to shared `SettingService` and `NotificationService` (M28). `FinanceScheduler` runs overdue recalculation at **00:10 IST** (M8), reconciles the last **35 days** of **money totals only** (not enquiries, lessons, breakdowns, or RTO tests — M34) at **02:00 IST** (accounting for credit notes), and queues daily dues reminders at **08:30 IST** using a single joined paged query skipping `needs_settlement = true` accounts and catching up missed days (M9, M29). Unused `DueReminderService.scheduleTestDueReminder` was removed (M10, M31).
- **Shared Conventions:** All entities extend `com.firstgear.shared.entity.BaseEntity` (S23), business dates use `com.firstgear.shared.util.BusinessTime`, and LIKE searches escape `\`, `%`, and `_` (L38).

---

## 2. File Inventory & Purpose

### Database Migrations
- `driving-school/src/main/resources/db/migration/V5__finance.sql` — Base 12 tables in schema `finance` (do not edit).
- `driving-school/src/main/resources/db/migration/V10__finance_fixes.sql` — WP4 fixes: `replaces_invoice_id`, `credited_amount`, partial unique `source_ref` (where `status <> 'CANCELLED'`), line-level `cgst_amount`/`sgst_amount`, `finance.credit_note` + `CREDIT_NOTE:2026-27` series, `finance.processed_lesson`, and unique partial index on `lower(learner_email)`.

### Entities & Enums (`com.firstgear.finance.entity`)
- All entities extend `com.firstgear.shared.entity.BaseEntity` (`BaseFinanceEntity` removed — S23).
- `Invoice.java`, `InvoiceLine.java`, `Instalment.java`, `Payment.java`, `LearnerAccount.java`, `Expense.java`, `TeachingEntry.java`, `Payroll.java`, `DailySummary.java`, `DailyCourseSummary.java`, `ReportShare.java`, `NumberSeries.java`, `CreditNote.java` — Plain `UUID` columns only (NO JPA relationship annotations, NO `@Data`).
- `InvoiceStatus.java`, `IncomeType.java`, `InstalmentStatus.java`, `PaymentEntryType.java`, `PaymentMode.java`, `ExpenseCategory.java`, `ExpenseMode.java`, `PayrollStatus.java`, `ReportType.java` — Java enums matching DB CHECK constraints.

### Repositories (`com.firstgear.finance.repository`)
- `InvoiceRepository.java` — Pessimistic locking (`findByIdForUpdate`), single-table DTO projection (`searchSummaries`, `findSummariesByLearnerId`), learner totals aggregation, daily reconciliation aggregate.
- `InvoiceLineRepository.java` — Line lookup, bulk status sync, daily course line & GST aggregates.
- `InstalmentRepository.java` — Invoice/learner/reminder queries, open-instalment contact copy update, cancel-all.
- `PaymentRepository.java` — Idempotent `findByRequestKey`, refund sum check, DTO-projected `searchPayments`, daily payment reconciliation aggregate.
- `LearnerAccountRepository.java` — Pessimistic lock (`findByLearnerIdForUpdate`), case-insensitive email/parent lookup, dues DTO projection (`findDues`, `findTopDues`), due/overdue sums.
- `ExpenseRepository.java` — `findBySourceRef`, DTO-projected `searchExpenses`, vehicle cost aggregate, daily expense reconciliation aggregate.
- `TeachingEntryRepository.java` — Idempotent `existsByLessonId`, month/instructor queries, bulk `assignPayrollId`, instructor hours aggregate.
- `PayrollRepository.java` — Unique `(instructor_id, month)` lookup, month/range listings.
- `DailySummaryRepository.java` — Atomic `ensureRow` (`ON CONFLICT DO NOTHING`) and `addDelta`.
- `DailyCourseSummaryRepository.java` — Atomic `upsertAdd` (`ON CONFLICT DO UPDATE`) and window delete for reconciliation.
- `ReportShareRepository.java` — `findByTokenHash`, atomic `incrementViewCount`.
- `NumberSeriesRepository.java` — `ensureSeries` + `PESSIMISTIC_WRITE` lock (`findBySeriesKeyForUpdate`).

### DTOs (`com.firstgear.finance.dto.request` & `dto.response`)
- **Requests (Java records with Jakarta Validation):**
  - `RecordPaymentRequest.java`
  - `RefundPaymentRequest.java`
  - `CancelInvoiceRequest.java`
  - `SetInstalmentsRequest.java` (with nested `InstalmentItemRequest`)
  - `CreateExpenseRequest.java`
  - `UpdateExpenseRequest.java` (includes `version`)
  - `GeneratePayrollRequest.java`
  - `AdjustPayrollRequest.java` (includes `version`)
  - `PayPayrollRequest.java` (includes `version`)
  - `CreateReportShareRequest.java`
- **Responses (Java records):**
  - `InvoiceSummaryResponse.java`, `InvoiceDetailResponse.java`, `InvoiceLineResponse.java`, `InstalmentResponse.java`
  - `PaymentResponse.java`, `ReceiptResponse.java`
  - `DueResponse.java`, `MyAccountResponse.java`
  - `ExpenseResponse.java`
  - `PayrollResponse.java`, `TeachingEntryResponse.java`, `MyEarningsResponse.java`
  - `DashboardResponse.java` (with nested `PeriodMetrics`, `CourseIncomeRow`, `TypeIncomeRow`, `VehicleCostRow`, `InstructorHoursRow`)
  - `ReportResponse.java`, `ReportShareCreatedResponse.java`, `SharedReportResponse.java`

### Mappers (`com.firstgear.finance.mapper`)
- `InvoiceMapper.java`, `InvoiceLineMapper.java`, `InstalmentMapper.java`, `PaymentMapper.java`, `LearnerAccountMapper.java`, `ExpenseMapper.java`, `TeachingEntryMapper.java`, `PayrollMapper.java`.

### Services & Exporters (`com.firstgear.finance.service` & `service.export`)
- `FinanceConstants.java` — `Asia/Kolkata` zone, SAC code `999293`, money rounding, Indian FY helper.
- `FinanceAccessService.java` — Role checks wrapping `CurrentUser`.
- `CommonIntegrationService.java` — Reads `common.setting` and enqueues deduplicated rows into `common.notification` via `JdbcTemplate`.
- `GstCalculationService.java` — Inclusive/exclusive GST, CGST/SGST paise-exact split, zero GST for government fees.
- `NumberSeriesService.java` — `Propagation.MANDATORY` gapless FY invoice/receipt number generator.
- `SummaryService.java` — `Propagation.MANDATORY` atomic delta updates to `daily_summary` & `daily_course_summary`.
- `LearnerAccountService.java` — Account lifecycle, balance recalculation, `LearnerBalanceChanged` publishing, ownership verification, contact-copy updates.
- `InvoiceService.java` — Enrolment/extra-lesson/government-fee billing, cancellation, instalment editing, PDF export.
- `PaymentService.java` — Idempotent payment recording, oldest-first instalment allocation, OWNER-only refunds, receipt JSON/PDF export.
- `ExpenseService.java` — Manual expense CRUD, `VehicleCostRecorded` upsert/correction, `SALARY` expense creation.
- `PayrollService.java` — `TeachingEntry` recording, payroll generation/adjustment/approval/payment, instructor `MyEarningsResponse`.
- `DueReminderService.java` — Daily due reminders (3d before, day 0, weekly overdue) + `scheduleTestDueReminder` (7d before test).
- `SummaryReconciliationService.java` — Recalculates last 35 days of money figures & `daily_course_summary`, correcting and logging any drift.
- `DashboardService.java` — Single-call OWNER dashboard.
- `ReportService.java` — 8 report types + PII-free shareable snapshot builder + CSV/XLSX/PDF export dispatch.
- `ReportShareService.java` — SHA-256 token hashing, creation, revocation, public read-only view.
- `FinanceScheduler.java` — `@Scheduled` cron jobs (`08:30 IST` reminders, `02:00 IST` reconciliation).
- `export/SimplePdfWriter.java` — Dependency-free PDF 1.4 generator (invoices, receipts, reports).
- `export/SimpleXlsxWriter.java` — Dependency-free OOXML `.xlsx` + CSV generator.

### Exceptions, Listeners, Controllers
- `exception/FinanceException.java`, `FinanceNotFoundException.java`, `FinanceConflictException.java`, `FinanceForbiddenException.java`, `FinanceBadRequestException.java`, `FinanceExceptionHandler.java` (scoped `@RestControllerAdvice` returning `com.firstgear.shared.dto.ErrorResponse`).
- `listener/FinanceEventListener.java` — Same-transaction `@EventListener` for all 10 subscribed events.
- `controller/InvoiceController.java`, `PaymentController.java`, `AccountController.java`, `ExpenseController.java`, `PayrollController.java`, `DashboardAndReportController.java`.

---

## 3. Database Tables (Schema `finance`)

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `finance.invoice` | Immutable issued GST bills (all snapshots) | `UNIQUE(invoice_no)`, `UNIQUE(source_ref)`, idx `(learner_id)`, `(status, issued_on)` |
| `finance.invoice_line` | Bill line items (school fees vs `GOVERNMENT_FEE`) | `FK(invoice_id)`, idx `(issued_on, income_type, course_code)`, `(invoice_id)` |
| `finance.instalment` | Payment schedule with live contact copies | `FK(invoice_id)`, `UNIQUE(invoice_id, instalment_no)`, idx `(status, due_on)`, `(learner_id)` |
| `finance.payment` | Receipts & refunds (append-only) | `FK(invoice_id)`, `UNIQUE(receipt_no)`, `UNIQUE(request_key)`, `CHECK(mode='CASH' OR reference_no non-blank)`, idx `(paid_at)`, `(learner_id)`, `(invoice_id)` |
| `finance.learner_account` | Single-table dues & portal lookup | `UNIQUE(learner_id)`, partial idx `(total_due) WHERE total_due > 0`, lower-email indexes |
| `finance.expense` | Manual, vehicle, and salary expenses | partial `UNIQUE(source_ref) WHERE source_ref IS NOT NULL`, idx `(expense_on, category)` |
| `finance.teaching_entry` | Per-lesson instructor pay snapshot | `UNIQUE(lesson_id)`, idx `(instructor_id, taught_on)`, `(taught_on)`, lower-email idx |
| `finance.payroll` | Monthly instructor payroll | `UNIQUE(instructor_id, month)`, `CHECK(day=1)`, `CHECK(adjustment_note required if adj != 0)` |
| `finance.daily_summary` | Pre-aggregated daily KPIs & cash/billed metrics | `UNIQUE(summary_on)` |
| `finance.daily_course_summary` | Pre-aggregated course & income-type revenue | `UNIQUE(summary_on, course_code, income_type)` |
| `finance.report_share` | Expiring/revocable public figure snapshots (`jsonb`) | `UNIQUE(token_hash)` |
| `finance.number_series` | Gapless FY invoice/receipt counters | `UNIQUE(series_key)`; seeded for `INVOICE:2026-27` and `RECEIPT:2026-27` |

---

## 4. API Endpoints (Base path `/api/v1`)

| Method & Path | Role | Notes |
|---|---|---|
| `GET /invoices` | STAFF, OWNER, LEARNER (own), PARENT (child w/ `learnerId`) | Filters: `status`, `learnerId`, `from`, `to`, `q`; paged |
| `GET /invoices/{id}` | STAFF, OWNER, own LEARNER, allowed PARENT | Separate `lines` & `governmentFeeLines` |
| `GET /invoices/{id}/pdf` | STAFF, OWNER, own LEARNER, allowed PARENT | Returns `application/pdf` |
| `POST /invoices/{id}/cancel` | OWNER | 409 if any net paid amount > 0 |
| `POST /invoices/{id}/reissue` | OWNER | Reissues a `CANCELLED` invoice with new number & `replacesInvoiceId` (M4) |
| `PUT /invoices/{id}/instalments` | STAFF, OWNER | Allowed before first payment; sum must equal `grandTotal` |
| `POST /payments` | STAFF, OWNER | Locks invoice before idempotency check (M21); 409 on mismatched `requestKey` (M25); validates `paidAt` (M26) |
| `GET /payments` | STAFF, OWNER, own LEARNER, allowed PARENT | Filters: `invoiceId`, `learnerId`, `entryType`, `mode`, `from`, `to` |
| `GET /payments/{id}/receipt` | STAFF, OWNER, own LEARNER, allowed PARENT | JSON by default; PDF with `?format=pdf` |
| `POST /payments/{id}/refund` | OWNER | Creates new `REFUND` row |
| `GET /dues` | STAFF, OWNER | Single-table query from `learner_account` (`total_due > 0`) |
| `POST /accounts/{learnerId}/settle` | OWNER | Issues credit note, cancels open instalments, sets due to 0, clears `needs_settlement` (M24, M11) |
| `GET /accounts/{learnerId}/credit-notes` | STAFF, OWNER, own LEARNER, allowed PARENT | Credit notes issued on settlement |
| `GET /me/account` | LEARNER | Matched by `learner_email` (lower-case) |
| `GET /me/children/{learnerId}/account` | PARENT | Matched by `parent_email` AND `parent_can_view=true` |
| `POST /expenses` | STAFF, OWNER | 403 for STAFF on `SALARY` (M5); `vehicleCode` required if `vehicleId` set (M17) |
| `GET /expenses` | STAFF, OWNER | Excludes `SALARY` for STAFF (M5); filters: `category`, `vehicleId`, `from`, `to` |
| `PATCH /expenses/{id}` | STAFF, OWNER | 403 for STAFF on `SALARY`; 409 for any row with `source_ref` (M12); optimistic lock `version` |
| `GET /payroll?month=` | OWNER | 403 for STAFF; accepts `YYYY-MM` or `YYYY-MM-DD` (M18) |
| `POST /payroll/generate` | OWNER | Builds/refreshes `DRAFT` payroll rows from all unpaid entries up to month end (M6) |
| `POST /payroll/{id}/adjust` | OWNER | Additions/deductions (note required if non-zero) |
| `POST /payroll/{id}/approve` | OWNER | `DRAFT` -> `APPROVED`; assigns `teaching_entry.payroll_id` (M7) |
| `POST /payroll/{id}/pay` | OWNER | `APPROVED` -> `PAID`; creates `SALARY` expense (does not alter `payroll_id`) |
| `GET /me/earnings?month=` | INSTRUCTOR | Own hours & pay only; accepts `YYYY-MM` or `YYYY-MM-DD` (M18) |
| `GET /dashboard?from=&to=` | OWNER | 403 for STAFF; single call, no joins |
| `GET /reports/{type}?from=&to=&format=` | OWNER | Types: `SUMMARY`, `INCOME_BY_COURSE`, `INCOME_BY_TYPE`, `GST`, `EXPENSES`, `VEHICLE_COST`, `PAYROLL`, `DUES`; formats: `json`, `csv`, `xlsx`, `pdf` |
| `POST /reports/reconcile?days=35` | OWNER | Manual reconciliation for 1..3660 days (M34) |
| `GET /report-shares` | OWNER | Lists share links without `tokenHash` (M19) |
| `POST /report-shares` | OWNER | Returns raw `token` once; default 7 days valid |
| `DELETE /report-shares/{id}` | OWNER | Revokes share link |
| `GET /shared-reports/{token}` | **Public (no login)** | 404 if unknown, expired, or revoked; figures only |

---

## 5. Events Published & Listened

- **Published:**
  - `LearnerBalanceChanged(UUID learnerId, BigDecimal totalBilled, BigDecimal totalPaid, BigDecimal totalDue, BigDecimal overdueAmount, LocalDate nextDueOn)`
- **Listened (`@EventListener`, same transaction):**
  - `EnquiryCreated(LocalDate createdOn, ...)` -> `daily_summary.enquiries + 1`
  - `EnquiryConverted(LocalDate enquiryCreatedOn, ...)` -> `daily_summary.enquiries_converted + 1` on `enquiryCreatedOn`
  - `EnrolmentActivated(...)` -> creates & issues GST bill, 2 instalments, `learner_account`, publishes `LearnerBalanceChanged`
  - `EnrolmentCancelled(UUID learnerId, ...)` -> sets `learner_account.needs_settlement = true`
  - `LearnerContactChanged(UUID learnerId, String fullName, String phone, String email, String parentEmail, Boolean parentCanView, ...)` -> updates `learner_account` & open instalments (never invoices/receipts)
  - `GovernmentFeeAdded(UUID feeRefId, UUID learnerId, String learnerName, String learnerPhone, String learnerEmail, String courseCode, String courseName, String description, BigDecimal amount, LocalDate paidOn)` -> creates non-GST `GOVERNMENT_FEE` bill
  - `RtoTestResultRecorded(String testType, int attemptNo, String status, LocalDate testedOn, ...)` -> updates `first_tests_taken` / `first_tests_passed` for driving attempt 1
  - `BreakdownReported(LocalDate reportedOn, ...)` -> `daily_summary.breakdowns + 1`
  - `VehicleCostRecorded(String sourceRef, String costType, LocalDate incurredOn, BigDecimal amount, String description, UUID vehicleId, String vehicleCode, String billPath)` -> upserts/corrects `finance.expense`
  - `LessonClosed(UUID lessonId, String lessonNo, LocalDate lessonDate, String outcome, UUID instructorId, String instructorName, String instructorEmail, int minutes, BigDecimal hourlyRate, UUID learnerId, String learnerName, String learnerPhone, String learnerEmail, String courseCode, String courseName, BigDecimal chargeAmount)` -> updates lesson outcomes, creates idempotent `teaching_entry`, and creates extra-lesson bill if `chargeAmount > 0`

---

## 6. Assumptions & Integration Points (Check Before Compile!)

1. **Assumed Foundation classes (`com.firstgear.shared.*`):**
   - `com.firstgear.shared.security.CurrentUser` bean with methods `authUserId()`, `email()` (lower-case), `role()` (returns enum or String matching `OWNER`/`STAFF`/`INSTRUCTOR`/`LEARNER`/`PARENT`).
   - `com.firstgear.shared.dto.PageResponse<T>` record `(List<T> items, int page, int size, long totalItems, int totalPages)`.
   - `com.firstgear.shared.dto.ErrorResponse` record `(String code, String message, Map<String, String> fieldErrors, String traceId)`.
   - Event records in `com.firstgear.shared.event.*` — **align exact field names/types** in section 5 when merging with Foundation's `shared.event` package.
2. **SecurityConfig:** Foundation must permit `GET /api/v1/shared-reports/**` without authentication. All other `/api/v1/**` finance endpoints require a valid JWT.
3. **Scheduling:** Foundation's main app class must have `@EnableScheduling` so `FinanceScheduler` runs.
4. **Settings & Notifications (`common` schema):** `CommonIntegrationService` reads `common.setting` and inserts into `common.notification` via `JdbcTemplate` (matching Prompt 0 schema exactly) to avoid guessing Foundation's service class names. Can be refactored to delegate to Foundation's `SettingService`/`NotificationService` during integration if desired.
5. **Driving-test-due reminder:** Prompt 0 does not define an `RtoTestBooked` shared event, so `DueReminderService.scheduleTestDueReminder(learnerId, testDate)` is provided as a hook to be invoked when a test is booked (either via a new event or listener).
6. **Zero extra Maven dependencies:** PDF (`SimplePdfWriter`) and Excel `.xlsx` (`SimpleXlsxWriter`) are implemented in pure Java 21 JDK, so `pom.xml` requires no extra PDF/POI libraries.
7. **Default SAC code:** `999293` (commercial training & coaching services) is used for taxable lines; accountant should confirm.
8. **Enrolment instalment split:** Default 50/50 (`half1 = round(grandTotal / 2)`, `half2 = grandTotal - half1`); `On joining` due date = issue date, `Before test` due date = `null` (`due_before_test = true`).
9. **Parent listing `/invoices` & `/payments`:** Parents must pass `?learnerId=<childId>` on list endpoints; verified against `learner_account.parent_email` and `parent_can_view = true`.
10. **Instructor `/me/earnings`:** Matches `teaching_entry.instructor_email` (lower-case). Returns 403 if no teaching entry exists for that email yet.

---

## 7. What the Tester Must Verify (Prompt 4 Checklist)

1. Course **10,500**, paid **5,000** and **3,000**, then two extra lessons at **450** -> total due is **3,400**.
2. At **18%** with `price_includes_gst = true`, **10,500** gives taxable **8,898.31**, GST **1,601.69** (CGST **800.85**, SGST **800.84**), grand total **10,500.00**.
3. Government fee appears in `governmentFeeLines` / `governmentFeeTotal`, has `0` GST, and does **not** change `billedNet` or `daily_course_summary`.
4. **50** bills issued in parallel get **50** sequential numbers with no gap and no repeat.
5. Same payment sent twice with one `requestKey` is saved once and returns the existing receipt.
6. Two parallel payments cannot together exceed the invoice `dueAmount` (one succeeds, one gets 409 `EXCEEDS_DUE`).
7. **120 hours** (`7200` min) at **₹200/hr** gives **₹24,000.00**. Changing rate next month does not alter earlier `teaching_entry` rows.
8. Handling the same `LessonClosed` twice creates **1** `teaching_entry` and **1** extra-lesson invoice.
9. An enquiry created in November that converts in December increments **November's** `enquiries_converted` / conversion rate.
10. Running `SummaryReconciliationService.reconcileLastNDays(35)` detects and corrects a `daily_summary` row modified manually in SQL and logs the discrepancy.
11. A shared report returns **404** after expiry or `DELETE /report-shares/{id}`, and its JSON contains **no** learner names, phones, or emails.
12. A `STAFF` JWT receives **403** on `/api/v1/payroll/**`, `/api/v1/dashboard`, `/api/v1/reports/**`, `/api/v1/report-shares/**`, `/api/v1/invoices/{id}/cancel`, and `/api/v1/payments/{id}/refund`.
13. `LearnerContactChanged` updates `learner_account` and open `instalment` rows only — issued `invoice` and `payment` snapshots remain unchanged.
14. `VehicleCostRecorded` with the same `sourceRef` updates the existing `expense` row and adjusts `daily_summary.expenses` by the delta (e.g., 2000 -> 1500 lowers expenses by 500).
