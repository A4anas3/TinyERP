# Antigravity build prompt for FirstGear Driving School

Build a working, phone-friendly ERP for a driving school in Pune. Deliver the application in `frontend/`. Use React, **strict TypeScript**, Vite, React Router and Tailwind. TypeScript overrides the older JavaScript rule in README sections 9 and WP7. Keep the repository's package boundaries. Leave both backends, migrations, Docker files and root files alone.

## Start with the contracts

Read the root README, driving-school/README.md, driving-school/MODULE_README.md, the fleet, finance and training MODULE_README files under `driving-school/src/main/java/com/firstgear/`, and docs/AUTH_SERVICE.md. Check the current controllers, request and response records, enums, validation, security config and service access checks before wiring a screen. The root plan predates the training code. Both training/schedule and training/progress exist. Use the route tables below as your screen checklist. Recheck any difference against the current source.

Build real flows. Use fixtures only in tests. Never invent an endpoint, simulate a successful save or assume a planned feature has shipped. If an API fails, keep the rest usable and report the method, path, role, status and trace ID without private data. A controller in source still needs a live integration test.

## App shell and interaction rules

- Aim for the information density and familiar controls of Odoo. Use a collapsible left sidebar with grouped modules, active item and labels. The top bar has a drawer toggle, breadcrumbs, permitted search, notification count, account menu and logout. Only staff and owner have school-wide search. Show personal navigation on phones and keep public pages outside the shell.
- Use a white background, dark text, muted dividers, one strong primary colour, consistent spacing and clear focus rings. Use text and icons with status colours. Make targets at least 44 px on phones. At 360 px use stacked fields, list cards, an agenda and sticky main actions. Keep wide tables or timelines inside their own scroll areas. Support keyboard use, labelled fields, dialog focus return, screen readers and reduced motion.
- Give each module a title, record count where available, New when supported and a view switcher. Lists have debounced search, filter chips, saved non-sensitive view preferences, Group By, sortable headers and paging. Keep safe filters in the URL and restore them on Back. Cancel stale requests. Use only listed query parameters. Where grouping or search is local, label it “This page” and never present page counts as totals. Do not fetch every page to fake grouping.
- Use compact, accessible lists for enquiries, licence cases and breakdowns. Show stage, key dates, responsible person when available and next action. Open a record on click. Allow a stage move only through a valid action, including required input and confirmation. Keep the old stage on failure.
- Forms start in read mode with a status pipeline, summary, tabs, related record counts and an activity panel. Edit opens a draft. Save validates and submits once. Discard restores the last server values. Warn on navigation with unsaved changes. Show Delete only for a matching DELETE operation. Confirm and Cancel follow the record's real state rules. Distinguish cancelling a record from dismissing a dialog. Ask for reasons and show financial or schedule consequences before destructive actions. Print opens the authorised PDF or a clean print layout without navigation or private notes.
- Build chatter from actual follow-ups, learner history, call logs, lesson notes and returned events. Show date, author when supplied, next activity and overdue flags. Offer only supported actions such as Add follow-up. There is no general comment or task API.
- Every view needs loading, empty, filtered-empty, success, permission and recoverable failure states. Show skeletons on first load, retain data during safe refreshes and show when it is stale. Refresh affected details, lists, related counts and dashboards after saves. Keep drafts on validation failure.

## Role and menu matrix

Use the primary role from the school identity response for the workspace. A dash hides the menu, route, action, shortcuts and data requests. Check the same permission policy before loading a route, rendering a button and running a mutation. Refuse deep links with a clear No access screen. Server checks still decide access. Never guess ownership from a URL.

| Menu | OWNER | STAFF | INSTRUCTOR | LEARNER | PARENT |
|---|---|---|---|---|---|
| Dashboard / start | Business KPIs and Today | Today | My timetable | My next lesson | My children |
| Enquiry | Manage | Manage | — | — | — |
| Learners | Manage, verify | Manage, verify | — | My profile, documents, review | Child summary only |
| Courses | Manage prices and inclusions | Read and select | — | Enrolled course | Child course |
| Scheduling | All operations, package backfill | Calendar, packages, calls, classes | Assigned lessons and attendance | Own bookings and classes | Child lessons, read |
| Instructors | Profiles, shifts, leave, rates | Profiles, shifts, leave | — | — | — |
| Vehicles | Manage, retire, correct km, costs | Fleet operations | Options, fuel and report breakdown | — | — |
| Training Progress | Manage, edit skills | Notes, progress, feedback, questions | Assigned notes, progress, readiness | Own progress, feedback, mocks | Child progress |
| Licence/RTO | Manage | Manage | — | My case and tests | Child summary |
| Billing | All, refunds, settlement, payroll | Invoices, instalments, collections, dues, non-salary expenses | My earnings | My account | Child account |
| Notifications | Own and urgent | Own and urgent | Own | Own | Own |
| Reports | Reports, downloads, shares | — | — | — | — |
| Settings | Manage | — | — | — | — |

Keep personal access within the authenticated identity. Parents choose only a child returned by the server with current consent. Clear child data on switching or revoked access. Never expose staff notes, other families, salaries or answer keys through hidden columns, tooltips, exports, caches or prefetch. Staff may see an instructor's hasRate flag. Only owners fetch rates. School OWNER does not grant auth-service administration.

## Login, session and transport

Use build-time origins `VITE_AUTH_API_BASE_URL` (default http://localhost:8081) and `VITE_API_BASE_URL` (default http://localhost:8082). Paths below already include their prefixes. Use `VITE_GOOGLE_CLIENT_ID` only when configured. Match the deployed browser origin to backend CORS and email link settings. Keep all keys and signing secrets out of Vite.

| Screen or action | Auth-service method and path | JSON fields or result |
|---|---|---|
| Sign up | POST /auth/signup | email, password, fullName → UserResponse, then verification |
| Verify at /verify-email?token=… | POST /auth/verify-email | token |
| Resend verification | POST /auth/resend-verification | email |
| Forgot password | POST /auth/forgot-password | email |
| Reset at /reset-password?token=… | POST /auth/reset-password | token, newPassword |
| Login | POST /auth/login | email, password → TokenResponse |
| Google sign-in | POST /auth/google | idToken from Google → TokenResponse |
| Profile | GET /auth/me | Bearer → id, email, fullName, emailVerified, roles |
| Refresh | POST /auth/refresh | refreshToken → replacement TokenResponse |
| Logout | POST /auth/logout | refreshToken → 204 |

1. Validate against auth DTOs. Show verification and reset messages without revealing account existence. Read email link tokens once, remove them from browser history and prevent duplicate submissions.
2. Keep accessToken and refreshToken in memory. A full reload can require sign-in. TokenResponse also has tokenType and expiresIn in seconds. Send `Authorization: Bearer <accessToken>` only to trusted protected routes. Never log tokens or put them in storage or query strings. The school server verifies JWTs. The browser needs no signing keys.
3. Call `GET /api/v1/health/me` before loading private screens. Use authUserId, email, role and roles. Primary priority is OWNER, STAFF, INSTRUCTOR, LEARNER, PARENT. Do not translate ADMIN or USER in the client. An auth account can lack a school role. Explain missing access after a valid login and avoid refresh loops. Support pasting a school test JWT in development only, with no auth refresh or production entry point.
4. Refresh before expiry or once on a protected 401. Share one refresh across concurrent requests, replace both tokens together, recheck identity and replay each rejected request at most once. Never refresh on login, public links, refresh itself or 403. On failed refresh return to login. Logout revokes the latest refresh token and always clears memory, in-flight work, streams and caches. Ignore late responses from previous sessions.
5. Use one typed HTTP layer with separate auth, school, public, raw file and download modes. Handle 201, empty 204, arrays, objects, streams and binary results. School pages use items, page, size, totalItems, totalPages. Start page at zero. Use supported sort fields only. Keep UUIDs as strings. Show rupees with Indian grouping and two decimals. Use decimal-safe money calculations and trust server totals. Show Asia/Kolkata times, preserve date-only values as YYYY-MM-DD and send instants with an offset or Z.
6. School errors contain code, message, fieldErrors as field/message pairs, traceId and sometimes alternativeSlots. Auth errors use status, error, message, timestamp and a fieldErrors map. Handle plain or missing error bodies too. Focus the first invalid field on 400/422. Explain 403, 404 and expired links. On 409 keep edits, show the conflict and reload for comparison. Send version only where declared. Honour 429 backoff. Offer retry for failed reads. For uncertain writes check the server before trying again. Reuse the same requestKey for the same payment, refund, fee or call attempt and generate a fresh key for a new action.
7. For attachments request a signed upload with category, fileName, mimeType and sizeBytes. Allow JPEG, PNG or PDF up to 10 MiB. Use learner-docs for learner documents. PUT raw bytes with matching Content-Type to the returned signed URL, then attach filePath using the module DTO. Treat URLs as temporary secrets. Use returned download links or the permitted download-url endpoint. Never display raw storage paths. Resolve relative URLs against the correct origin. Fetch protected PDFs and exports with Bearer, check content type and revoke object URLs after use.
8. Poll the unread inbox every 20 seconds while signed in and visible. Staff and owner may also use the urgent SSE stream with an authenticated fetch reader. Reconnect with backoff and deduplicate by ID. Keep polling if streaming fails. Mark read through the API and guard notification links by role.

## Build the workflows

Use the screen names in the API reference below to find every action. Share components across roles while keeping each role's data source explicit.

### Today, enquiry and enrolment

- Today shows follow-ups due, tests within seven days, tests without cars, licences expiring in 30 days and documents awaiting verification. Add call counts, unconfirmed lessons, reassignment work and fleet reminders from their own endpoints. Link cards to filtered queues.
- Use quick search before creating a duplicate. The enquiry form captures learner and caller separately, contact details, source, course, preferences, pickup, licence, trial and next follow-up. The enquiry list shows NEW, CONTACTED, TRIAL_BOOKED, TRIAL_DONE, CONVERTED and LOST. Provide follow-up, book/cancel trial, lose with reason, reopen and convert. Preserve existing values and collect only missing learner and parent information. Keep parent consent explicit.
- Open the converted learner directly. Use tabs for contact and pickup, history, documents, enrolments, licence, packages, lessons, progress and billing. Use the returned learner ID throughout. For documents show type, masked ID, verification state, preview, verify or reject with reason. Allow replacement by a new upload where accepted.
- Select an active course, vehicle type, lesson count and discount. Show course inclusions, minimum age, pricing model and licence help. Owners can maintain courses and deactivate them. Preserve historic prices. Track DRAFT, AWAITING_SIGNATURE, ACTIVE, COMPLETED and CANCELLED. Send the form and display its formPath and expiry. Refresh after signing before offering activation. Show cancellation impact. Check the resulting invoice and training package before offering any recovery action.
- Public browser route `/enrolment-forms/:token` shows the returned terms, signer name, acceptance checkbox and finger or mouse signature pad with Clear. Submit a PNG or JPEG base64 signature within 700000 characters. Prevent blank signatures and double submission. Show completion, invalid, already used and expired states without loading protected data.

### Scheduling, instructors and operator calls

- Start with an IST day calendar by instructor or vehicle. Overlay lessons, holds, leave and vehicle blocks. Provide previous, today, next, week and accessible agenda views. Use the lessons date filters for the week and the timetable for day detail. Show status and confirmation separately. Include needs-attention and unconfirmed lists.
- Open a package by learner and enrolment. Show total, used, booked, remaining and preferences. Only the owner can backfill a missing package. Find ranked slots for at most seven days at a time. Honour pickup, vehicle and instructor filters. Use bookable vehicles for scheduling. Never infer availability from an empty calendar cell.
- Book one lesson or preview a plan and submit the selected slots. Show returned warnings, charge acceptance and confirmation choices. Support move, cancel, confirm, reassign and give-back. Explain a late count or extra fee before acceptance. Collect a reason for overrides. On SLOT_TAKEN display alternativeSlots and refetch availability. Refresh the package, calendar and call list together.
- Maintain instructor profiles, teaching capabilities, daily limit, shifts and leave. Confirm before replacing shifts or removing leave. After sick leave or a vehicle breakdown, show affected lessons and reassignment results. Send unresolved items to the attention list. Keep rate history and effective date changes in an owner-only panel.
- The instructor opens assigned lessons from My timetable. Provide Start, Close and No-show with kilometre readings, end time, COMPLETED or STOPPED, reason and trial feedback as applicable. Only staff or owner can override paid minutes with a reason. Follow close with the note screen. Never call the staff lesson list from an instructor session.
- For theory and simulator classes show capacity, teacher, room, time, recurrence and bookings. Let staff maintain sessions and places. Let assigned teachers open authorised class details, roster and attendance by known class ID. There is no instructor-wide class list in these controllers. Learners use only their own class and booking routes.

**Operator call-confirm list**

1. Put Calls beside Calendar. Default to view=DUE. Add date, status and type filters, summary counts, priority, due time, attempts, contact, lesson, instructor, vehicle and claim expiry. Allow a manual task for a lesson. Keep the unconfirmed lesson queue distinct from due calls.
2. Next claims a task. Treat 204 as “No calls waiting”. Allow claim by ID and release. Show claimedByEmail and claimedUntil for the ten-minute claim. On CALL_TASK_TAKEN or CALL_TASK_CLOSED reload and stop editing. Never claim on hover or prefetch.
3. Open a call panel with tap-to-call numbers, other contact, pickup, earlier calls, other tasks for the phone, licence warning, lessons left, cancellation effect and alternative move slots. Select spokeTo from LEARNER, PARENT, OTHER or NOBODY.
4. Offer CONFIRMED, NO_ANSWER, BUSY, SWITCHED_OFF, WRONG_NUMBER, CALLBACK, UNDECIDED, RESCHEDULED and CANCELLED. Require callbackAt before lesson start for CALLBACK, a note for UNDECIDED, newFromAt for RESCHEDULED and cancelReason for CANCELLED. Include lessonVersion for lesson changes. Collect explicit late or extra charge acceptance and waiver reason when applicable.
5. Submit one call result. The backend handles the associated change. Do not also move, cancel or confirm the lesson. Refresh the returned task, logs, summary and calendar. Follow the server's nextCallAt. Keep manual close with reason separate from recording a successful call.

### Fleet, progress and licence

- Vehicles has dashboard, list and detail tabs for papers, maintenance, fuel, usage and breakdowns. Highlight expiry, service date and kilometres. Separate a cost correction from completing a service. Owners can retire, correct odometer with reason and see costs. Instructors use vehicle options for fuel and breakdown entry. Show report, acknowledge, in repair, resolve and repair-cost correction with the relevant fields.
- Fines show challan, vehicle, offence time, amount, due date, trace and payment status. Offer retrace, inspect possible drivers, confirm manually and record payment. Never silently choose between matches.
- Training Progress shows skills by vehicle type, practice history, overall rating, next focus and mock readiness. Use the instructor's notes-to-write queue. Notes require practice, overall rating 1–4, skillCode/rating pairs and version. Keep staffNote internal. Allow staff to handle feedback and maintain questions. Owners maintain skills.
- Learners can start, resume by ID and submit mock tests with questionNo and chosenOption. Show results, explanations and readiness only as returned. Use the learner's lesson feedback endpoint separately from the course review. Parents see permitted read-only progress.
- Licence case stages are DOCS_PENDING, DOCS_COLLECTED, LL_APPLIED, LL_TEST_BOOKED, LL_ISSUED, DL_TEST_BOOKED, PASSED, DL_ISSUED, RETEST_NEEDED, LL_EXPIRED and CLOSED. Show dates, expiry warnings, application details, test office, slot, booking reference and car availability. Respect server waiting periods and retest rules. List booked RTO tests first in slot order, before pagination. Record results once. Log government fees separately and refresh billing. Learner licence data comes from My learner and parent licence data from My children.

### Billing, dashboard, reports and settings

- Show invoices with lines, tax split, government fees, instalments, paid and due amounts. Use generated invoices. Record partial or full payments with mode, reference and date. Refresh balances and offer receipt preview or PDF. Show overdue dues and credit notes. Only owners cancel or reissue invoices, refund payments and settle accounts. Confirm amounts, reason and impact. Staff expense screens exclude SALARY in every view and editor.
- Payroll has month selection, generate, review, adjust additions or deductions with note, approve and mark paid with date and reference. Instructors see only their own hours and earnings.
- Owner dashboard offers Today, This week, This month and a custom period. Show billed net, GST, government fees, receipts, refunds, net received, expenses, total due, overdue, conversions and first-test pass rate. Keep cash received and billed income separate. Plot course income, payment mix, vehicle cost and instructor hours. Include top dues, legends, accessible data tables and filtered drill-downs. Use the actual period fields. Do not invent trends.
- Reports support SUMMARY, INCOME_BY_COURSE, INCOME_BY_TYPE, GST, EXPENSES, VEHICLE_COST, PAYROLL and DUES. Render JSON summary, columns and rows. Offer pdf, xlsx and csv downloads. Reconciliation is an explicit confirmed owner action. Manage snapshot links, expiry, views and revocation. Copy the frontend URL `/shared-reports/:token` on creation using the returned token. The returned shareUrl points to JSON. The public page shows only the snapshot and gracefully handles summary-only reports and expired or revoked links.
- Settings groups returned keys by school, hours, booking, fees, GST, licence, mock tests and alerts. Use appropriate numeric, boolean, time and text inputs. Save settingValue and version per key. Show validation beside the field. Never expose deployment secrets.

### Personal home pages

- Learner home combines My learner, packages, upcoming lessons, progress and account. Offer preferences, free slots, book, confirm, move, cancel, classes, documents, mocks, feedback, reviews, licence, bills and receipts. Show the right package for each course.
- Parent home starts with My children. Scope lessons, progress and account by learnerId. Pass learnerId on invoice and payment lists. Keep all child records read-only. Show a helpful empty state when no child is linked.
- Instructor home opens today's timetable with a date range picker, quick lesson actions, unfinished notes, assigned progress, breakdown, fuel and earnings. Use only permitted IDs from the session's data.
- Public pages need no session, private shell or analytics. Keep link tokens out of logs and referrers. Provide a clear way to request a fresh link from the school.

## Parallel work packages and file ownership

WP7 merges first. WP8, WP9 and WP10 then work in parallel in separate branches. Each owns its pages, feature API adapters, types and tests inside its folders. One writer per file. Coordinate shared changes through WP7. Keep builds green when sibling features are still absent.

| Package | Files owned | Deliverable |
|---|---|---|
| WP7 base | All of frontend/ except the feature folders handed off below | Project setup, lockfile, scripts, strict TS config, routing, shell, auth pages, session, shared permissions, HTTP, UI, notifications, shared contracts and test setup |
| WP8 staff | frontend/src/features/staff/** | Today, search, enquiry, learners, enrolment, course selection, licence, scheduling, calls, instructor operations, fleet, training administration, invoice collection, non-salary expenses. Reuse for OWNER |
| WP9 owner | frontend/src/features/owner/** | Dashboard, reports, shares, settings, payroll, owner finance actions, course and skill administration, rates, package backfill and owner fleet actions |
| WP10 personal and public | frontend/src/features/learner/**, frontend/src/features/parent/**, frontend/src/features/instructor/**, frontend/src/features/public/** | All personal workflows and both public token pages |

- WP7 sets up src/main.tsx, router.tsx, services/api.ts, services/auth.ts, permissions, shared DTO types, query keys, components/ui, components/erp, layouts and features/auth. Provide Button, Field, Dialog, DataTable, SearchBar, FilterBar, RecordForm, StatusPipeline, ActivityPanel, Calendar, Money, DateTime, FileField, KpiCard, Chart and state components.
- WP7 creates initial routes.tsx exports in each folder before handoff. Freeze a typed route and menu contract with role, path, label, order, icon and lazy page. Provide owner action slots or links from staff records using IDs. Put shared invoice, receipt, timetable and progress presentation in the base. Avoid imports between sibling features. Centralise dependencies and global styles in WP7.
- Feature teams replace their own stubs. Use pages, components, api.ts, types.ts and colocated tests. WP8 checks learner, fleet, training and finance integration. WP9 checks finance, shared and training. WP10 checks personal and public contracts across modules. Report gaps to the relevant backend package. Never patch another team's files.

## Definition of done

- From frontend/ on a clean checkout run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test -- --run` and `npm run build`. Provide these scripts and commit the lockfile. **The production build must pass** with strict type checking and output dist/. Fix errors at source. No disabled checks, fake success, hardcoded business data, unfinished routes or production test login.
- Test permission matrices, direct URL denial and absence of forbidden network requests for all five roles. Test expired sessions, concurrent 401s, logout, wrong role, consent removal, signed uploads, 204, validation, conflicting versions, duplicate submissions, unavailable slots and claim conflicts.
- Run browser tests at 360 px and desktop. Verify keyboard flow, refresh on a deep link, print and downloads. Exercise enquiry → trial → conversion → enrolment → phone signature → activation → invoice → payment → booking → call confirmation → start → close → note → progress → payroll. Check leave, breakdown, reassignment, RTO, mock result, parent access, report share and revocation.
- Verify against running services with authorised accounts. Record commands, exit results, role flows checked, changed files and unresolved dependencies. Distinguish fixture tests from live results. Do not declare completion if the build fails or a required flow is blocked.

## Screen to API reference

All 206 school operations below use the school origin. O = OWNER, S = STAFF, I = INSTRUCTOR, L = LEARNER, P = PARENT. Combined letters mean any listed role within its allowed scope. All means a valid school session. Link means a public token URL. These are API permissions. Use the narrower menu matrix for navigation. Finance permissions include service checks.

Replace path variables with encoded IDs or tokens. The query column lists accepted names. Check required values, defaults, date types and Pageable support in the controller. Request fields are top-level JSON names. Read the named record for required fields, nested items, constraints and null handling. Send only the relevant fields. Response names refer to the Java DTOs. PageResponse is paginated and List is an array.

### Billing · dues, personal accounts, settlement and credit notes

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/dues` | OS | q, page, size, sort | — | `PageResponse<DueResponse>` |
| `GET /api/v1/me/account` | L | — | — | `MyAccountResponse` |
| `GET /api/v1/me/children/{learnerId}/account` | P | — | — | `MyAccountResponse` |
| `POST /api/v1/accounts/{learnerId}/settle` | O | — | `SettleAccountRequest` · keepAmount, reason (optional body) | `SettlementResponse` |
| `GET /api/v1/accounts/{learnerId}/credit-notes` | OSLP | — | — | `List<CreditNoteResponse>` |

### Owner dashboard, reports, share manager and public snapshot

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/dashboard` | O | from, to | — | `DashboardResponse` |
| `GET /api/v1/reports/{type}` | O | from, to, format | — | `ReportResponse or file` |
| `POST /api/v1/reports/reconcile` | O | days | — | `Map<String, Object>` |
| `GET /api/v1/report-shares` | O | page, size, sort | — | `PageResponse<ReportShareSummaryResponse>` |
| `POST /api/v1/report-shares` | O | — | `CreateReportShareRequest` · title, reportType, periodFrom, periodTo, daysValid | `ReportShareCreatedResponse` |
| `DELETE /api/v1/report-shares/{id}` | O | — | — | `Void` |
| `GET /api/v1/shared-reports/{token}` | Link | — | — | `SharedReportResponse` |

### Billing · expenses

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/expenses` | OS | — | `CreateExpenseRequest` · expenseOn, category, amount, description, vehicleId, vehicleCode, mode, billPath | `ExpenseResponse` |
| `GET /api/v1/expenses` | OS | category, vehicleId, from, to, page, size, sort | — | `PageResponse<ExpenseResponse>` |
| `PATCH /api/v1/expenses/{id}` | OS | — | `UpdateExpenseRequest` · version, expenseOn, category, amount, description, vehicleId, vehicleCode, mode, billPath | `ExpenseResponse` |

### Billing · invoices, PDFs and instalments

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/invoices` | OSLP | status, learnerId, from, to, q, page, size, sort | — | `PageResponse<InvoiceSummaryResponse>` |
| `GET /api/v1/invoices/{id}` | OSLP | — | — | `InvoiceDetailResponse` |
| `GET /api/v1/invoices/{id}/pdf` | OSLP | — | — | `PDF` |
| `POST /api/v1/invoices/{id}/cancel` | O | — | `CancelInvoiceRequest` · reason, version | `InvoiceDetailResponse` |
| `POST /api/v1/invoices/{id}/reissue` | O | — | — | `InvoiceDetailResponse` |
| `PUT /api/v1/invoices/{id}/instalments` | OS | — | `SetInstalmentsRequest` · version, instalments | `InvoiceDetailResponse` |

### Billing · payments, receipts and refunds

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/payments` | OS | — | `RecordPaymentRequest` · invoiceId, amount, mode, referenceNo, paidAt, requestKey, note | `PaymentResponse` |
| `GET /api/v1/payments` | OSLP | invoiceId, learnerId, entryType, mode, from, to, page, size, sort | — | `PageResponse<PaymentResponse>` |
| `GET /api/v1/payments/{id}/receipt` | OSLP | format | — | `ReceiptResponse or PDF` |
| `POST /api/v1/payments/{id}/refund` | O | — | `RefundPaymentRequest` · amount, reason, requestKey, mode, referenceNo | `PaymentResponse` |

### Payroll and instructor earnings

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/payroll` | O | month | — | `List<PayrollResponse>` |
| `POST /api/v1/payroll/generate` | O | — | `GeneratePayrollRequest` · month | `List<PayrollResponse>` |
| `POST /api/v1/payroll/{id}/adjust` | O | — | `AdjustPayrollRequest` · version, additionAmount, deductionAmount, note | `PayrollResponse` |
| `POST /api/v1/payroll/{id}/approve` | O | — | — | `PayrollResponse` |
| `POST /api/v1/payroll/{id}/pay` | O | — | `PayPayrollRequest` · version, paidOn, paymentMode, paymentRef | `PayrollResponse` |
| `GET /api/v1/me/earnings` | I | month | — | `MyEarningsResponse` |

### Vehicles · breakdown list and instructor report

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/breakdowns` | OSI | — | `ReportBreakdownRequest` · vehicleId, lessonId, problem, location, photoPath, reportedByName, reportedByPhone, blockedUntil | `BreakdownResponse` |
| `GET /api/v1/breakdowns` | OS | vehicleId, status, page, size | — | `PageResponse<BreakdownResponse>` |
| `POST /api/v1/breakdowns/{id}/acknowledge` | OS | — | — | `BreakdownResponse` |
| `POST /api/v1/breakdowns/{id}/in-repair` | OS | — | — | `BreakdownResponse` |
| `POST /api/v1/breakdowns/{id}/resolve` | OS | — | `ResolveBreakdownRequest` · resolvedAt, repairCost, note, version | `BreakdownResponse` |
| `PATCH /api/v1/breakdowns/{id}/repair-cost` | OS | — | `UpdateBreakdownRepairCostRequest` · repairCost, note, version | `BreakdownResponse` |

### Vehicles · reminders and costs

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/fleet/reminders` | OS | — | — | `List<FleetReminderResponse>` |
| `GET /api/v1/fleet/costs` | O | month | — | `List<VehicleCostResponse>` |

### Vehicles · fuel

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/vehicles/{vehicleId}/fuel` | OSI | — | `AddFuelRequest` · filledAt, quantity, quantityUnit, amount, odometerKm, filledByName, receiptPath | `FuelResponse` |
| `GET /api/v1/vehicles/{vehicleId}/fuel` | OSI | from, to, page, size | — | `PageResponse<FuelResponse>` |
| `PATCH /api/v1/vehicles/{vehicleId}/fuel/{fuelId}` | OS | — | `UpdateFuelRequest` · filledAt, quantity, quantityUnit, amount, odometerKm, filledByName, receiptPath, version | `FuelResponse` |
| `DELETE /api/v1/vehicles/{vehicleId}/fuel/{fuelId}` | OS | — | — | `Void` |

### Vehicles · service planner

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/vehicles/{vehicleId}/services` | OS | — | `PlanServiceRequest` · serviceType, breakdownId, garageName, garagePhone, plannedFrom, plannedTo, odometerKm | `ServiceResponse` |
| `GET /api/v1/vehicles/{vehicleId}/services` | OS | status, serviceType, page, size | — | `PageResponse<ServiceResponse>` |
| `PATCH /api/v1/services/{id}` | OS | — | `CompleteServiceRequest` · status, plannedFrom, plannedTo, actualInAt, actualOutAt, odometerKm, workDone, cost, billPath, nextServiceOn, nextServiceKm, version | `ServiceResponse` |
| `DELETE /api/v1/services/{id}` | OS | — | — | `Void` |

### Vehicles · fines

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/fines` | OS | — | `AddFineRequest` · challanNo, registrationNo, offence, offenceAt, location, amount, dueOn, filePath | `FineResponse` |
| `GET /api/v1/fines` | OS | vehicleId, traceStatus, paymentStatus, page, size | — | `PageResponse<FineResponse>` |
| `GET /api/v1/fines/{id}` | OS | — | — | `FineResponse` |
| `PATCH /api/v1/fines/{id}` | OS | — | `UpdateFineRequest` · offence, offenceAt, location, amount, dueOn, filePath, version | `FineResponse` |
| `DELETE /api/v1/fines/{id}` | OS | — | — | `Void` |
| `POST /api/v1/fines/{id}/retrace` | OS | — | — | `FineResponse` |
| `POST /api/v1/fines/{id}/confirm-driver` | OS | — | `ConfirmDriverRequest` · driverName, note, version | `FineResponse` |
| `POST /api/v1/fines/{id}/pay` | OS | — | `PayFineRequest` · paidOn, paymentStatus, note, version | `FineResponse` |

### Vehicles · register, options, dashboard and detail

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/vehicles` | OS | — | `RegisterVehicleRequest` · code, registrationNo, vehicleType, make, model, manufactureYear, fuelType, transmission, dualControl, chassisNo, engineNo, registeredOn, odometerKm, nextServiceOn, nextServiceKm, photoPath | `VehicleDetailResponse` |
| `GET /api/v1/vehicles` | OS | vehicleType, status, dualControl, search, page, size, sortBy, sortDir | — | `PageResponse<VehicleSummaryResponse>` |
| `GET /api/v1/vehicles/options` | OSI | — | — | `List<VehicleOptionResponse>` |
| `GET /api/v1/vehicles/dashboard` | OS | — | — | `FleetDashboardResponse` |
| `GET /api/v1/vehicles/{id}` | OS | — | — | `VehicleDetailResponse` |
| `PATCH /api/v1/vehicles/{id}` | OS | — | `UpdateVehicleRequest` · make, model, manufactureYear, fuelType, transmission, dualControl, chassisNo, engineNo, registeredOn, nextServiceOn, nextServiceKm, photoPath, version | `VehicleDetailResponse` |
| `PATCH /api/v1/vehicles/{id}/odometer` | O | — | `CorrectOdometerRequest` · odometerKm, reason, version | `VehicleDetailResponse` |
| `POST /api/v1/vehicles/{id}/retire` | O | — | `RetireVehicleRequest` · reason, version | `VehicleDetailResponse` |

### Vehicles · papers

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/vehicles/{vehicleId}/documents` | OS | — | `AddVehicleDocumentRequest` · docType, documentNo, issuer, issuedOn, expiresOn, cost, filePath | `VehicleDocumentResponse` |
| `GET /api/v1/vehicles/{vehicleId}/documents` | OS | docType, currentOnly, page, size | — | `PageResponse<VehicleDocumentResponse>` |
| `PATCH /api/v1/vehicles/{vehicleId}/documents/{docId}` | OS | — | `UpdateVehicleDocumentRequest` · documentNo, issuer, issuedOn, expiresOn, cost, filePath, version | `VehicleDocumentResponse` |
| `DELETE /api/v1/vehicles/{vehicleId}/documents/{docId}` | OS | — | — | `Void` |

### Vehicles · usage

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/vehicles/{vehicleId}/usage` | OS | purpose, from, to, page, size | — | `PageResponse<UsageResponse>` |
| `POST /api/v1/vehicles/{vehicleId}/usage` | OS | — | `AddUsageRequest` · purpose, fromAt, toAt, otherDriverName, startKm, endKm | `UsageResponse` |

### Courses · catalogue and pricing

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/courses` | All | activeOnly | — | `List<CourseResponse>` |
| `POST /api/v1/courses` | O | — | `CreateCourseRequest` · code, name, vehicleType, pricingType, price, drivingLessons, lessonMinutes, simulatorSessions, includesTheory, includesRoadSigns, includesPickup, includesLicenceHelp, includesTestCar, licenceServiceAmount, extraLessonPrice, minAge, nextCourseCode, active | `CourseResponse` |
| `PATCH /api/v1/courses/{id}` | O | — | `UpdateCourseRequest` · name, vehicleType, pricingType, price, drivingLessons, lessonMinutes, simulatorSessions, includesTheory, includesRoadSigns, includesPickup, includesLicenceHelp, includesTestCar, licenceServiceAmount, extraLessonPrice, minAge, nextCourseCode, active, version | `CourseResponse` |

### Enquiry · pipeline, detail, follow-up, trial and conversion

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/enquiries` | OS | — | `CreateEnquiryRequest` · fullName, phone, email, dateOfBirth, enquirerName, enquirerRelation, enquirerPhone, source, vehicleType, courseCode, hasLearnerLicence, preferredDays, preferredTimeFrom, preferredTimeTo, pickupRequired, pickupAddress, pickupArea, pickupLat, pickupLng, wantsWomanInstructor, trialRequested, nextFollowUpAt, assignedToEmail | `EnquiryDetailResponse` |
| `GET /api/v1/enquiries` | OS | status, q, followUpDue, page, size, sort | — | `PageResponse<EnquirySummaryResponse>` |
| `GET /api/v1/enquiries/{id}` | OS | — | — | `EnquiryDetailResponse` |
| `PATCH /api/v1/enquiries/{id}` | OS | — | `UpdateEnquiryRequest` · fullName, phone, email, dateOfBirth, enquirerName, enquirerRelation, enquirerPhone, source, vehicleType, courseCode, hasLearnerLicence, preferredDays, preferredTimeFrom, preferredTimeTo, pickupRequired, pickupAddress, pickupArea, pickupLat, pickupLng, wantsWomanInstructor, trialRequested, nextFollowUpAt, assignedToEmail, version | `EnquiryDetailResponse` |
| `POST /api/v1/enquiries/{id}/follow-ups` | OS | — | `AddFollowUpRequest` · channel, note, nextFollowUpAt | `FollowUpResponse` |
| `POST /api/v1/enquiries/{id}/trial` | OS | — | `BookTrialRequest` · startsAt | `EnquiryDetailResponse` |
| `POST /api/v1/enquiries/{id}/trial/cancel` | OS | — | `CancelTrialRequest` · reason (optional body) | `EnquiryDetailResponse` |
| `POST /api/v1/enquiries/{id}/convert` | OS | — | `ConvertEnquiryRequest` · dateOfBirth, email, gender, address, parentName, parentPhone, parentEmail, parentCanView (optional body) | `LearnerDetailResponse` |
| `POST /api/v1/enquiries/{id}/lost` | OS | — | `MarkEnquiryLostRequest` · lostReason | `EnquiryDetailResponse` |
| `POST /api/v1/enquiries/{id}/reopen` | OS | — | `ReopenEnquiryRequest` · nextFollowUpAt | `EnquiryDetailResponse` |

### Learners · enrolment and signature links

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/enrolments` | OS | status, learnerId, courseCode, q, page, size, sort | — | `PageResponse<EnrolmentResponse>` |
| `GET /api/v1/enrolments/{id}` | OS | — | — | `EnrolmentResponse` |
| `POST /api/v1/enrolments` | OS | — | `CreateEnrolmentRequest` · learnerId, courseCode, vehicleType, lessonsCount, discountAmount | `EnrolmentResponse` |
| `POST /api/v1/enrolments/{id}/send-form` | OS | — | — | `EnrolmentFormLinkResponse` |
| `POST /api/v1/enrolments/{id}/activate` | OS | — | — | `EnrolmentResponse` |
| `POST /api/v1/enrolments/{id}/cancel` | OS | — | `CancelEnrolmentRequest` · cancelReason | `EnrolmentResponse` |

### Public signing page

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/enrolment-forms/{token}` | Link | — | — | `EnrolmentFormResponse` |
| `POST /api/v1/enrolment-forms/{token}` | Link | — | `SignFormRequest` · signedByName, signatureImageBase64, accepted | `SignedFormConfirmationResponse` |

### Learners · directory, profile, history and family home

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/learners` | OS | status, licenceStage, q, page, size, sort | — | `PageResponse<LearnerSummaryResponse>` |
| `GET /api/v1/learners/{id}` | OS | — | — | `LearnerDetailResponse` |
| `PATCH /api/v1/learners/{id}` | OS | — | `UpdateLearnerRequest` · fullName, phone, email, dateOfBirth, gender, address, pickupRequired, pickupAddress, pickupArea, pickupLat, pickupLng, wantsWomanInstructor, parentName, parentPhone, parentEmail, parentCanView, version | `LearnerDetailResponse` |
| `GET /api/v1/learners/{id}/history` | OS | — | — | `LearnerHistoryResponse` |
| `GET /api/v1/me/learner` | L | — | — | `MyLearnerResponse` |
| `GET /api/v1/me/children` | P | — | — | `List<ChildSummaryResponse>` |

### Learners · documents and verification

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/learners/{id}/documents` | OSL | — | `AddDocumentRequest` · docType, idLastFour, filePath, fileName, mimeType | `DocumentResponse` |
| `GET /api/v1/learners/{id}/documents` | OSL | — | — | `List<DocumentResponse>` |
| `POST /api/v1/documents/{id}/verify` | OS | — | — | `DocumentResponse` |
| `POST /api/v1/documents/{id}/reject` | OS | — | `RejectDocumentRequest` · rejectReason | `DocumentResponse` |

### Licence list, case, test booking and fees

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/licence-cases` | OS | stage, expiringInDays, page, size, sort | — | `PageResponse<LicenceCaseResponse>` |
| `GET /api/v1/licence-cases/{id}` | OS | — | — | `LicenceCaseResponse` |
| `PATCH /api/v1/licence-cases/{id}` | OS | — | `UpdateLicenceCaseRequest` · handledBy, stage, llApplicationNo, llNumber, llIssuedOn, llExpiresOn, dlNumber, dlIssuedOn, note, version | `LicenceCaseResponse` |
| `POST /api/v1/licence-cases/{id}/tests` | OS | — | `BookRtoTestRequest` · testType, slotAt, rtoOffice, bookingRef | `RtoTestResponse` |
| `POST /api/v1/licence-cases/{id}/government-fees` | OS | — | `AddGovernmentFeeRequest` · description, amount, paidOn, requestKey | `GovernmentFeeSubmittedResponse` |
| `GET /api/v1/licence-cases/{id}/government-fees` | OS | — | — | `List<GovernmentFeeResponse>` |

### Learner review

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/me/reviews/{id}` | L | — | `SubmitReviewRequest` · rating, comment, offerStatus | `ReviewResponse` |

### RTO calendar and results

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/rto-tests` | OS | q, status, testType, licenceCaseId, fromDate, toDate, page, size, sort | — | `PageResponse<RtoTestResponse>` |
| `POST /api/v1/rto-tests/{id}/result` | OS | — | `RecordTestResultRequest` · status, resultNote, llNumber, llIssuedOn | `RtoTestResponse` |

### Top bar · quick search

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/search` | OS | q | — | `List<SearchResultResponse>` |

### Dashboard · Today

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/staff/today` | OS | — | — | `StaffTodayResponse` |

### Shared attachment controls

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/files/upload-url` | All | — | `SignedUploadRequest` · category, fileName, mimeType, sizeBytes | `SignedUrlResponse` |
| `GET /api/v1/files/download-url` | OS | filePath | — | `SignedUrlResponse` |
| `PUT /api/v1/files/content/{token}` | Link | — | Raw bytes | `Void` |
| `GET /api/v1/files/content/{token}` | Link | — | — | `File bytes` |

### Session and workspace selection

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/health/me` | All | — | — | `CurrentUser` |

### Top bar and notification inbox

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/notifications` | All | unreadOnly, page, size, sort | — | `PageResponse<NotificationResponse>` |
| `POST /api/v1/notifications/{id}/read` | All | — | — | `NotificationResponse` |
| `GET /api/v1/notifications/stream` | OS | — | — | `SSE` |

### Settings editor

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/settings` | O | — | — | `List<SettingResponse>` |
| `GET /api/v1/settings/{key}` | O | — | — | `SettingResponse` |
| `PATCH /api/v1/settings/{key}` | O | — | `UpdateSettingRequest` · settingValue, version | `SettingResponse` |

### Scheduling · classes, roster and attendance

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/classes` | OS | — | `CreateClassRequest` · sessionType, title, room, vehicleType, startsAt, endsAt, teacherInstructorId, teacherName, capacity, repeatDays, repeatUntil | `List<ClassSummaryResponse>` |
| `GET /api/v1/classes` | OS | sessionType, status, vehicleType, from, to, page, size, sort | — | `PageResponse<ClassSummaryResponse>` |
| `GET /api/v1/classes/{id}` | OSI | — | — | `ClassSummaryResponse` |
| `PATCH /api/v1/classes/{id}` | OS | — | `UpdateClassRequest` · title, room, vehicleType, startsAt, endsAt, teacherInstructorId, teacherName, capacity, version | `ClassSummaryResponse` |
| `POST /api/v1/classes/{id}/cancel` | OS | — | `CancelClassRequest` · reason | `ClassSummaryResponse` |
| `POST /api/v1/classes/{id}/bookings` | OS | — | `BookPlaceRequest` · learnerId, vehicleType | `ClassBookingResponse` |
| `POST /api/v1/class-bookings/{id}/cancel` | OS | — | — | `ClassBookingResponse` |
| `GET /api/v1/classes/{id}/bookings` | OSI | page, size, sort | — | `PageResponse<ClassBookingResponse>` |
| `POST /api/v1/classes/{id}/attendance` | OSI | — | `MarkAttendanceRequest` · items | `List<ClassBookingResponse>` |

### Training · lesson notes and instructor queue

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/lessons/{id}/note` | OSI | — | — | `LessonNoteResponse` |
| `PUT /api/v1/lessons/{id}/note` | OSI | — | `WriteLessonNoteRequest` · practised, overallRating, nextFocus, staffNote, skills, version | `LessonNoteResponse` |
| `GET /api/v1/me/notes-to-write` | I | page, size, sort | — | `PageResponse<LessonNoteResponse>` |

### Training · learner mocks and readiness list

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/me/mock-tests` | L | — | `StartMockTestRequest` · vehicleType | `MockTestPaperResponse` |
| `GET /api/v1/me/mock-tests` | L | vehicleType, status, page, size, sort | — | `PageResponse<MockTestSummaryResponse>` |
| `GET /api/v1/me/mock-tests/{id}` | L | — | — | `Object` |
| `POST /api/v1/me/mock-tests/{id}/submit` | L | — | `SubmitMockTestRequest` · answers (optional body) | `MockTestResultResponse` |
| `GET /api/v1/mock-readiness` | OSI | vehicleType, ready, page, size, sort | — | `PageResponse<ReadinessResponse>` |

### Learner classes

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/me/classes` | L | sessionType, from, to, page, size, sort | — | `PageResponse<MyClassResponse>` |
| `POST /api/v1/me/classes/{id}/bookings` | L | — | `BookPlaceRequest` · learnerId, vehicleType (optional body) | `MyClassResponse` |
| `POST /api/v1/me/class-bookings/{id}/cancel` | L | — | — | `MyClassResponse` |

### Learner and parent progress, lesson feedback

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/me/progress` | L | vehicleType | — | `MyProgressResponse` |
| `GET /api/v1/me/children/{learnerId}/progress` | P | vehicleType | — | `MyProgressResponse` |
| `POST /api/v1/me/lessons/{id}/feedback` | L | — | `GiveFeedbackRequest` · rating, comment | `FeedbackResponse` |

### Training · learner progress and feedback queue

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/learners/{learnerId}/progress` | OSI | vehicleType | — | `ProgressResponse` |
| `GET /api/v1/lesson-feedback` | OS | maxRating, from, to, page, size, sort | — | `PageResponse<FeedbackResponse>` |
| `POST /api/v1/lesson-feedback/{id}/handled` | OS | — | `HandleFeedbackRequest` · note | `FeedbackResponse` |

### Training · question bank

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/questions` | OS | vehicleType, topic, active, q, page, size, sort | — | `PageResponse<QuestionResponse>` |
| `POST /api/v1/questions` | OS | — | `CreateQuestionRequest` · code, vehicleType, topic, questionText, picturePath, option1, option2, option3, option4, correctOption, explanation | `QuestionResponse` |
| `PATCH /api/v1/questions/{id}` | OS | — | `UpdateQuestionRequest` · vehicleType, topic, questionText, picturePath, option1, option2, option3, option4, correctOption, explanation, active, version | `QuestionResponse` |

### Training · skill catalogue

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/skills` | All | vehicleType, active, page, size, sort | — | `PageResponse<SkillResponse>` |
| `POST /api/v1/skills` | O | — | `CreateSkillRequest` · code, name, vehicleType, sortOrder | `SkillResponse` |
| `PATCH /api/v1/skills/{id}` | O | — | `UpdateSkillRequest` · name, sortOrder, active, version | `SkillResponse` |

### Scheduling · operator calls and log

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/call-tasks` | OS | view, date, status, type, page, size, sort | — | `PageResponse<CallTaskSummaryResponse>` |
| `GET /api/v1/call-tasks/summary` | OS | date | — | `CallTaskCountsResponse` |
| `POST /api/v1/call-tasks/next` | OS | — | — | `CallTaskDetailResponse` |
| `GET /api/v1/call-tasks/{id}` | OS | — | — | `CallTaskDetailResponse` |
| `POST /api/v1/call-tasks/{id}/claim` | OS | — | — | `CallTaskDetailResponse` |
| `POST /api/v1/call-tasks/{id}/release` | OS | — | — | `CallTaskSummaryResponse` |
| `POST /api/v1/call-tasks/{id}/calls` | OS | — | `RecordCallRequest` · outcome, spokeTo, note, callbackAt, newFromAt, instructorId, cancelReason, waiveLate, waiveReason, acceptExtraCharge, acceptLateCount, lessonVersion, requestKey | `CallResultResponse` |
| `POST /api/v1/call-tasks` | OS | — | `CreateCallTaskRequest` · lessonId, reasonText, dueAt | `CallTaskSummaryResponse` |
| `POST /api/v1/call-tasks/{id}/close` | OS | — | `CloseCallTaskRequest` · reason | `CallTaskSummaryResponse` |
| `GET /api/v1/call-logs` | OS | from, to, calledBy, lessonId, page, size, sort | — | `PageResponse<CallLogResponse>` |

### Parent lesson list

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/me/children/{learnerId}/lessons` | P | page, size, sort | — | `PageResponse<ChildLessonResponse>` |

### Instructors · profiles, shifts, leave and rates

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/instructors` | OS | — | `CreateInstructorRequest` · code, fullName, phone, email, gender, canTeachCar, canTeachScooter, maxMinutesPerDay, joinedOn | `InstructorDetailResponse` |
| `GET /api/v1/instructors` | OS | active, q, page, size, sort | — | `PageResponse<InstructorSummaryResponse>` |
| `GET /api/v1/instructors/{id}` | OS | — | — | `InstructorDetailResponse` |
| `PATCH /api/v1/instructors/{id}` | OS | — | `UpdateInstructorRequest` · fullName, phone, email, gender, canTeachCar, canTeachScooter, maxMinutesPerDay, joinedOn, active, version | `InstructorDetailResponse` |
| `PUT /api/v1/instructors/{id}/shifts` | OS | — | `SetShiftsRequest` · shifts | `InstructorDetailResponse` |
| `POST /api/v1/instructors/{id}/leave` | OS | — | `AddLeaveRequest` · leaveType, fromAt, toAt, note | `LeaveResponse` |
| `GET /api/v1/instructors/{id}/leave` | OS | — | — | `List<LeaveResponse>` |
| `DELETE /api/v1/leave/{id}` | OS | — | — | `LeaveResponse` |
| `PUT /api/v1/instructors/{id}/rate` | O | — | `SetRateRequest` · hourlyRate, fromDate | `InstructorRateResponse` |
| `GET /api/v1/instructors/{id}/rates` | O | — | — | `List<InstructorRateResponse>` |

### Scheduling · lessons, attention, confirmation and plans

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/lessons` | OS | fromDate, toDate, status, kind, learnerId, instructorId, vehicleId, confirmation, page, size, sort | — | `PageResponse<LessonSummaryResponse>` |
| `GET /api/v1/lessons/needs-attention` | OS | — | — | `List<LessonSummaryResponse>` |
| `GET /api/v1/lessons/unconfirmed` | OS | date | — | `List<LessonSummaryResponse>` |
| `GET /api/v1/lessons/{id}` | OS | — | — | `LessonDetailResponse` |
| `POST /api/v1/lessons` | OS | — | `BookLessonRequest` · packageId, fromAt, instructorId, vehicleId, acceptExtraCharge, confirmedWithLearner, overrideReason | `BookingResultResponse<LessonSummaryResponse>` |
| `POST /api/v1/lessons/{id}/move` | OS | — | `MoveLessonRequest` · newFromAt, instructorId, vehicleId, acceptLateCount, waiveLate, reason, confirmedWithLearner, version | `BookingResultResponse<LessonSummaryResponse>` |
| `POST /api/v1/lessons/{id}/cancel` | OS | — | `CancelLessonRequest` · cancelledBy, reason, acceptLateCount, waiveLate, version | `LessonSummaryResponse` |
| `POST /api/v1/lessons/{id}/reassign` | OS | — | `ReassignLessonRequest` · instructorId, vehicleId, allowOffShift, reason, version | `LessonSummaryResponse` |
| `POST /api/v1/lessons/{id}/give-back` | OS | — | `GiveBackLessonRequest` · reason | `LessonSummaryResponse` |
| `POST /api/v1/lessons/{id}/confirm` | OS | — | `ConfirmLessonRequest` · via, note | `LessonSummaryResponse` |
| `POST /api/v1/lesson-plans/preview` | OS | — | `PlanLessonsRequest` · packageId, startOn, daysOfWeek, preferredTime, count, instructorId | `LessonPlanResponse` |
| `POST /api/v1/lesson-plans` | OS | — | `BookPlanRequest` · packageId, confirmedWithLearner, acceptExtraCharge, slots | `LessonPlanResponse` |

### Scheduling · day-of-lesson actions

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `POST /api/v1/lessons/{id}/start` | OSI | — | `StartLessonRequest` · startKm (optional body) | `LessonSummaryResponse` |
| `POST /api/v1/lessons/{id}/close` | OSI | — | `CloseLessonRequest` · endedAt, endKm, closeAs, stopReason, trialFeedback, paidMinutes, paidMinutesReason (optional body) | `LessonSummaryResponse` |
| `POST /api/v1/lessons/{id}/no-show` | OSI | — | `NoShowRequest` · note, endKm (optional body) | `LessonSummaryResponse` |

### Learner slots, bookings and package preferences

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/me/slots` | L | vehicleType, from, to, instructorId | — | `List<MyFreeSlotResponse>` |
| `GET /api/v1/me/lessons` | L | page, size, sort | — | `PageResponse<MyLessonResponse>` |
| `POST /api/v1/me/lessons` | L | — | `BookMyLessonRequest` · packageId, fromAt, instructorId, acceptExtraCharge | `BookingResultResponse<MyLessonResponse>` |
| `POST /api/v1/me/lessons/{id}/move` | L | — | `MoveMyLessonRequest` · newFromAt, instructorId, acceptLateCount, version | `BookingResultResponse<MyLessonResponse>` |
| `POST /api/v1/me/lessons/{id}/cancel` | L | — | `CancelMyLessonRequest` · reason, acceptLateCount, version | `MyLessonResponse` |
| `POST /api/v1/me/lessons/{id}/confirm` | L | — | — | `MyLessonResponse` |
| `GET /api/v1/me/packages` | L | — | — | `List<MyPackageResponse>` |
| `PATCH /api/v1/me/packages/{id}/preferences` | L | — | `UpdatePreferencesRequest` · preferredDays, preferredTimeFrom, preferredTimeTo, version | `MyPackageResponse` |

### Instructor home · timetable

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/me/timetable` | I | from, to | — | `List<InstructorLessonResponse>` |

### Scheduling · packages and bookable vehicles

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/bookable-vehicles` | OS | type, date | — | `List<BookableVehicleResponse>` |
| `GET /api/v1/packages` | OS | learnerId, status, withoutBooking, page, size, sort | — | `PageResponse<PackageSummaryResponse>` |
| `GET /api/v1/packages/{id}` | OS | — | — | `PackageDetailResponse` |
| `PATCH /api/v1/packages/{id}/preferences` | OS | — | `UpdatePreferencesRequest` · preferredDays, preferredTimeFrom, preferredTimeTo, version | `PackageDetailResponse` |
| `POST /api/v1/packages` | O | — | `CreatePackageRequest` · enrolmentId, enrolmentNo, learnerId, learnerName, learnerPhone, learnerEmail, parentName, parentPhone, parentEmail, parentCanView, courseCode, courseName, vehicleType, lessonMinutes, lessonsTotal, simulatorSessions, includesTheory, includesRoadSigns, includesTestCar, extraLessonPrice, pickupRequired, pickupAddress, pickupArea, pickupLat, pickupLng, wantsWomanInstructor, preferredDays, preferredTimeFrom, preferredTimeTo, hasLearnerLicence, llNumber, llExpiresOn, hasDrivingLicence, activatedAt | `PackageDetailResponse` |

### Scheduling · slot finder and calendar

| Method and path | Roles | Query | Body | Response |
|---|---|---|---|---|
| `GET /api/v1/slots` | OS | learnerId, vehicleType, from, to, instructorId, womanOnly, pickup | — | `List<FreeSlotResponse>` |
| `GET /api/v1/timetable` | OS | date | — | `TimetableResponse` |
