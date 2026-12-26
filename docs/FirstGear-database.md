# FirstGear database guide

PostgreSQL metadata snapshot ? 26 December 2026 ? 67 application tables ? 1,230 columns ? 36 foreign keys

The driving_school database contains 61 tables. The auth_db database contains six public tables. Flyway history is excluded. Paths start at TinyERP. SQL only means there is no separate entity. The linked Java file handles the table.

Read each join from source to target. N:1 means several source rows can reference one target. 1:1 means at most one source per target. Nullable keys can be empty. Only FK rows are enforced by PostgreSQL. Other matches describe application IDs, codes or possible file lookups. Historical codes and paths can have no current match.

Example ? EnquiryFollowUp.enquiryId maps to learner.enquiry_follow_up.enquiry_id ? learner.enquiry.id. One enquiry can have many notes. Enrolment joins Course on course_code ? code. Learner.enquiry_id is not unique in PostgreSQL, even though conversion normally reuses the existing learner.

Users and roles form a many-to-many relationship through public.user_roles. Learners and courses connect through learner.enrolment. The learner auth_user_id is text and users.id is UUID in another database. Compare with the UUID string only when the identity corresponds.

BaseEntity is a mapped superclass. Its columns live in each mapped table. Generic references such as notification.ref_type + ref_id, source_ref and attention_ref depend on the event type. For example BREAKDOWN:<uuid> refers to fleet.breakdown.id. Email, name and display-code snapshots are not treated as foreign keys.

## Tables and entities

| Table | Entity | Primary key | Purpose | Java location |
|---|---|---|---|---|
| common.notification | Notification | id | Queues messages and tracks delivery | [driving-school/src/main/java/com/firstgear/shared/entity/Notification.java](../driving-school/src/main/java/com/firstgear/shared/entity/Notification.java) |
| common.setting | Setting | id | School configuration | [driving-school/src/main/java/com/firstgear/shared/entity/Setting.java](../driving-school/src/main/java/com/firstgear/shared/entity/Setting.java) |
| common.stored_file | StoredFile | id | Uploaded file metadata | [driving-school/src/main/java/com/firstgear/shared/entity/StoredFile.java](../driving-school/src/main/java/com/firstgear/shared/entity/StoredFile.java) |
| finance.credit_note | CreditNote | id | Invoice credits | [driving-school/src/main/java/com/firstgear/finance/entity/CreditNote.java](../driving-school/src/main/java/com/firstgear/finance/entity/CreditNote.java) |
| finance.daily_course_summary | DailyCourseSummary | id | Daily totals by course | [driving-school/src/main/java/com/firstgear/finance/entity/DailyCourseSummary.java](../driving-school/src/main/java/com/firstgear/finance/entity/DailyCourseSummary.java) |
| finance.daily_summary | DailySummary | id | Daily financial totals | [driving-school/src/main/java/com/firstgear/finance/entity/DailySummary.java](../driving-school/src/main/java/com/firstgear/finance/entity/DailySummary.java) |
| finance.expense | Expense | id | School and vehicle expenses | [driving-school/src/main/java/com/firstgear/finance/entity/Expense.java](../driving-school/src/main/java/com/firstgear/finance/entity/Expense.java) |
| finance.instalment | Instalment | id | Scheduled invoice payments | [driving-school/src/main/java/com/firstgear/finance/entity/Instalment.java](../driving-school/src/main/java/com/firstgear/finance/entity/Instalment.java) |
| finance.invoice | Invoice | id | Learner bills | [driving-school/src/main/java/com/firstgear/finance/entity/Invoice.java](../driving-school/src/main/java/com/firstgear/finance/entity/Invoice.java) |
| finance.invoice_line | InvoiceLine | id | Individual bill items | [driving-school/src/main/java/com/firstgear/finance/entity/InvoiceLine.java](../driving-school/src/main/java/com/firstgear/finance/entity/InvoiceLine.java) |
| finance.learner_account | LearnerAccount | id | Learner balances | [driving-school/src/main/java/com/firstgear/finance/entity/LearnerAccount.java](../driving-school/src/main/java/com/firstgear/finance/entity/LearnerAccount.java) |
| finance.number_series | NumberSeries | id | Document numbering | [driving-school/src/main/java/com/firstgear/finance/entity/NumberSeries.java](../driving-school/src/main/java/com/firstgear/finance/entity/NumberSeries.java) |
| finance.payment | Payment | id | Receipts and reversals | [driving-school/src/main/java/com/firstgear/finance/entity/Payment.java](../driving-school/src/main/java/com/firstgear/finance/entity/Payment.java) |
| finance.payroll | Payroll | id | Instructor pay periods | [driving-school/src/main/java/com/firstgear/finance/entity/Payroll.java](../driving-school/src/main/java/com/firstgear/finance/entity/Payroll.java) |
| finance.processed_lesson | SQL only | lesson_id | Prevents duplicate lesson charges | [driving-school/src/main/java/com/firstgear/finance/listener/FinanceEventListener.java](../driving-school/src/main/java/com/firstgear/finance/listener/FinanceEventListener.java) |
| finance.report_share | ReportShare | id | Shared report access | [driving-school/src/main/java/com/firstgear/finance/entity/ReportShare.java](../driving-school/src/main/java/com/firstgear/finance/entity/ReportShare.java) |
| finance.teaching_entry | TeachingEntry | id | Teaching work for payroll | [driving-school/src/main/java/com/firstgear/finance/entity/TeachingEntry.java](../driving-school/src/main/java/com/firstgear/finance/entity/TeachingEntry.java) |
| fleet.breakdown | Breakdown | id | Vehicle faults and repair status | [driving-school/src/main/java/com/firstgear/fleet/entity/Breakdown.java](../driving-school/src/main/java/com/firstgear/fleet/entity/Breakdown.java) |
| fleet.fuel_log | FuelLog | id | Fuel purchases | [driving-school/src/main/java/com/firstgear/fleet/entity/FuelLog.java](../driving-school/src/main/java/com/firstgear/fleet/entity/FuelLog.java) |
| fleet.service_record | ServiceRecord | id | Maintenance visits | [driving-school/src/main/java/com/firstgear/fleet/entity/ServiceRecord.java](../driving-school/src/main/java/com/firstgear/fleet/entity/ServiceRecord.java) |
| fleet.traffic_fine | TrafficFine | id | Challans and usage tracing | [driving-school/src/main/java/com/firstgear/fleet/entity/TrafficFine.java](../driving-school/src/main/java/com/firstgear/fleet/entity/TrafficFine.java) |
| fleet.vehicle | Vehicle | id | Fleet register | [driving-school/src/main/java/com/firstgear/fleet/entity/Vehicle.java](../driving-school/src/main/java/com/firstgear/fleet/entity/Vehicle.java) |
| fleet.vehicle_document | VehicleDocument | id | Insurance and other papers | [driving-school/src/main/java/com/firstgear/fleet/entity/VehicleDocument.java](../driving-school/src/main/java/com/firstgear/fleet/entity/VehicleDocument.java) |
| fleet.vehicle_monthly_cost | VehicleMonthlyCost | id | Monthly vehicle spending | [driving-school/src/main/java/com/firstgear/fleet/entity/VehicleMonthlyCost.java](../driving-school/src/main/java/com/firstgear/fleet/entity/VehicleMonthlyCost.java) |
| fleet.vehicle_usage_log | VehicleUsageLog | id | Vehicle use by time and driver | [driving-school/src/main/java/com/firstgear/fleet/entity/VehicleUsageLog.java](../driving-school/src/main/java/com/firstgear/fleet/entity/VehicleUsageLog.java) |
| learner.course | Course | id | Course catalogue and prices | [driving-school/src/main/java/com/firstgear/learner/entity/Course.java](../driving-school/src/main/java/com/firstgear/learner/entity/Course.java) |
| learner.enquiry | Enquiry | id | Prospective learners and trial requests | [driving-school/src/main/java/com/firstgear/learner/entity/Enquiry.java](../driving-school/src/main/java/com/firstgear/learner/entity/Enquiry.java) |
| learner.enquiry_follow_up | EnquiryFollowUp | id | Contact history and next action | [driving-school/src/main/java/com/firstgear/learner/entity/EnquiryFollowUp.java](../driving-school/src/main/java/com/firstgear/learner/entity/EnquiryFollowUp.java) |
| learner.enrolment | Enrolment | id | Signed course admission and agreed price | [driving-school/src/main/java/com/firstgear/learner/entity/Enrolment.java](../driving-school/src/main/java/com/firstgear/learner/entity/Enrolment.java) |
| learner.government_fee | GovernmentFee | id | Licence-related government fees | [driving-school/src/main/java/com/firstgear/learner/entity/GovernmentFee.java](../driving-school/src/main/java/com/firstgear/learner/entity/GovernmentFee.java) |
| learner.learner | Learner | id | Registered learner profile | [driving-school/src/main/java/com/firstgear/learner/entity/Learner.java](../driving-school/src/main/java/com/firstgear/learner/entity/Learner.java) |
| learner.learner_document | LearnerDocument | id | Learner document verification | [driving-school/src/main/java/com/firstgear/learner/entity/LearnerDocument.java](../driving-school/src/main/java/com/firstgear/learner/entity/LearnerDocument.java) |
| learner.licence_case | LicenceCase | id | Licence application progress | [driving-school/src/main/java/com/firstgear/learner/entity/LicenceCase.java](../driving-school/src/main/java/com/firstgear/learner/entity/LicenceCase.java) |
| learner.licence_stage_log | LicenceStageLog | id | Licence stage history | [driving-school/src/main/java/com/firstgear/learner/entity/LicenceStageLog.java](../driving-school/src/main/java/com/firstgear/learner/entity/LicenceStageLog.java) |
| learner.review | Review | id | Learner review and follow-up | [driving-school/src/main/java/com/firstgear/learner/entity/Review.java](../driving-school/src/main/java/com/firstgear/learner/entity/Review.java) |
| learner.rto_test | RtoTest | id | Driving test booking and result | [driving-school/src/main/java/com/firstgear/learner/entity/RtoTest.java](../driving-school/src/main/java/com/firstgear/learner/entity/RtoTest.java) |
| learner.scheduling_request | SQL only | id | Learner preferences recorded by staff | [driving-school/src/main/java/com/firstgear/learner/controller/SchedulingRequestController.java](../driving-school/src/main/java/com/firstgear/learner/controller/SchedulingRequestController.java) |
| training.bookable_vehicle | BookableVehicle | id | Scheduler copy of fleet vehicles | [driving-school/src/main/java/com/firstgear/training/schedule/entity/BookableVehicle.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/BookableVehicle.java) |
| training.calendar_hold | CalendarHold | id | Time reserved for a person | [driving-school/src/main/java/com/firstgear/training/schedule/entity/CalendarHold.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/CalendarHold.java) |
| training.call_log | CallLog | id | Call outcomes | [driving-school/src/main/java/com/firstgear/training/schedule/entity/CallLog.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/CallLog.java) |
| training.call_task | CallTask | id | Pending calls and assignments | [driving-school/src/main/java/com/firstgear/training/schedule/entity/CallTask.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/CallTask.java) |
| training.class_booking | ClassBooking | id | Class attendance and reservations | [driving-school/src/main/java/com/firstgear/training/progress/entity/ClassBooking.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/ClassBooking.java) |
| training.class_session | ClassSession | id | Theory and simulator sessions | [driving-school/src/main/java/com/firstgear/training/progress/entity/ClassSession.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/ClassSession.java) |
| training.instructor | Instructor | id | Instructor profiles | [driving-school/src/main/java/com/firstgear/training/schedule/entity/Instructor.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/Instructor.java) |
| training.instructor_leave | InstructorLeave | id | Instructor absences | [driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorLeave.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorLeave.java) |
| training.instructor_rate | InstructorRate | id | Effective teaching rates | [driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorRate.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorRate.java) |
| training.instructor_shift | InstructorShift | id | Working hours | [driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorShift.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/InstructorShift.java) |
| training.learner_skill | LearnerSkill | id | Latest skill progress | [driving-school/src/main/java/com/firstgear/training/progress/entity/LearnerSkill.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/LearnerSkill.java) |
| training.lesson | Lesson | id | Bookings, trials and test sessions | [driving-school/src/main/java/com/firstgear/training/schedule/entity/Lesson.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/Lesson.java) |
| training.lesson_change_log | LessonChangeLog | id | Lesson change history | [driving-school/src/main/java/com/firstgear/training/schedule/entity/LessonChangeLog.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/LessonChangeLog.java) |
| training.lesson_feedback | LessonFeedback | id | Post-lesson feedback | [driving-school/src/main/java/com/firstgear/training/progress/entity/LessonFeedback.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/LessonFeedback.java) |
| training.lesson_note | LessonNote | id | Instructor lesson notes | [driving-school/src/main/java/com/firstgear/training/progress/entity/LessonNote.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/LessonNote.java) |
| training.lesson_package | LessonPackage | id | Lesson credits and scheduling preferences | [driving-school/src/main/java/com/firstgear/training/schedule/entity/LessonPackage.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/LessonPackage.java) |
| training.lesson_skill | LessonSkill | id | Skill ratings per lesson | [driving-school/src/main/java/com/firstgear/training/progress/entity/LessonSkill.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/LessonSkill.java) |
| training.mock_answer | MockAnswer | id | Individual quiz responses | [driving-school/src/main/java/com/firstgear/training/progress/entity/MockAnswer.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/MockAnswer.java) |
| training.mock_test | MockTest | id | Practice exam attempts | [driving-school/src/main/java/com/firstgear/training/progress/entity/MockTest.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/MockTest.java) |
| training.progress_package_copy | ProgressPackageCopy | id | Enrolment data for progress tracking | [driving-school/src/main/java/com/firstgear/training/progress/entity/ProgressPackageCopy.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/ProgressPackageCopy.java) |
| training.question | Question | id | Practice question bank | [driving-school/src/main/java/com/firstgear/training/progress/entity/Question.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/Question.java) |
| training.readiness | Readiness | id | Learner readiness assessment | [driving-school/src/main/java/com/firstgear/training/progress/entity/Readiness.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/Readiness.java) |
| training.skill | Skill | id | Skills by vehicle type | [driving-school/src/main/java/com/firstgear/training/progress/entity/Skill.java](../driving-school/src/main/java/com/firstgear/training/progress/entity/Skill.java) |
| training.vehicle_block | VehicleBlock | id | Vehicle unavailability intervals | [driving-school/src/main/java/com/firstgear/training/schedule/entity/VehicleBlock.java](../driving-school/src/main/java/com/firstgear/training/schedule/entity/VehicleBlock.java) |
| public.email_tokens | EmailToken | id | Email verification and recovery tokens | [auth-service/src/main/java/com/odoo/auth/token/entity/EmailToken.java](../auth-service/src/main/java/com/odoo/auth/token/entity/EmailToken.java) |
| public.oauth_accounts | OAuthAccount | id | Linked external identities | [auth-service/src/main/java/com/odoo/auth/user/entity/OAuthAccount.java](../auth-service/src/main/java/com/odoo/auth/user/entity/OAuthAccount.java) |
| public.refresh_tokens | RefreshToken | id | Session renewal tokens | [auth-service/src/main/java/com/odoo/auth/token/entity/RefreshToken.java](../auth-service/src/main/java/com/odoo/auth/token/entity/RefreshToken.java) |
| public.roles | Role | id | Role catalogue | [auth-service/src/main/java/com/odoo/auth/user/entity/Role.java](../auth-service/src/main/java/com/odoo/auth/user/entity/Role.java) |
| public.user_roles | SQL only | user_id, role_id | Many-to-many user and role assignments | [auth-service/src/main/java/com/odoo/auth/user/entity/User.java](../auth-service/src/main/java/com/odoo/auth/user/entity/User.java) |
| public.users | User | id | Login accounts | [auth-service/src/main/java/com/odoo/auth/user/entity/User.java](../auth-service/src/main/java/com/odoo/auth/user/entity/User.java) |

## Relationships

| Source table | Source column | Target table | Target column | Ratio | Mapping | Entities |
|---|---|---|---|---|---|---|
| finance.credit_note | learner_id | learner.learner | id | N:1 | ID match | CreditNote ? Learner |
| finance.credit_note | invoice_id | finance.invoice | id | N:1 | FK | CreditNote ? Invoice |
| finance.daily_course_summary | course_code | learner.course | code | N:1 | Code match | DailyCourseSummary ? Course |
| finance.expense | vehicle_id | fleet.vehicle | id | N:1 | ID match | Expense ? Vehicle |
| finance.expense | bill_path | common.stored_file | file_path | N:1 | Possible file match | Expense ? StoredFile |
| finance.instalment | invoice_id | finance.invoice | id | N:1 | FK | Instalment ? Invoice |
| finance.instalment | learner_id | learner.learner | id | N:1 | ID match | Instalment ? Learner |
| finance.invoice | learner_id | learner.learner | id | N:1 | ID match | Invoice ? Learner |
| finance.invoice | enrolment_id | learner.enrolment | id | N:1 | ID match | Invoice ? Enrolment |
| finance.invoice | course_code | learner.course | code | N:1 | Code match | Invoice ? Course |
| finance.invoice | pdf_path | common.stored_file | file_path | N:1 | Possible file match | Invoice ? StoredFile |
| finance.invoice | replaces_invoice_id | finance.invoice | id | N:1 | FK | Invoice ? Invoice |
| finance.invoice_line | invoice_id | finance.invoice | id | N:1 | FK | InvoiceLine ? Invoice |
| finance.invoice_line | learner_id | learner.learner | id | N:1 | ID match | InvoiceLine ? Learner |
| finance.invoice_line | course_code | learner.course | code | N:1 | Code match | InvoiceLine ? Course |
| finance.invoice_line | lesson_id | training.lesson | id | N:1 | ID match | InvoiceLine ? Lesson |
| finance.learner_account | learner_id | learner.learner | id | 1:1 | ID match | LearnerAccount ? Learner |
| finance.payment | invoice_id | finance.invoice | id | N:1 | FK | Payment ? Invoice |
| finance.payment | learner_id | learner.learner | id | N:1 | ID match | Payment ? Learner |
| finance.payment | course_code | learner.course | code | N:1 | Code match | Payment ? Course |
| finance.payment | reverses_payment_id | finance.payment | id | N:1 | ID match | Payment ? Payment |
| finance.payment | receipt_path | common.stored_file | file_path | N:1 | Possible file match | Payment ? StoredFile |
| finance.payroll | instructor_id | training.instructor | id | N:1 | ID match | Payroll ? Instructor |
| finance.processed_lesson | lesson_id | training.lesson | id | 1:1 | ID match | SQL only ? Lesson |
| finance.teaching_entry | lesson_id | training.lesson | id | 1:1 | ID match | TeachingEntry ? Lesson |
| finance.teaching_entry | instructor_id | training.instructor | id | N:1 | ID match | TeachingEntry ? Instructor |
| finance.teaching_entry | payroll_id | finance.payroll | id | N:1 | ID match | TeachingEntry ? Payroll |
| fleet.breakdown | vehicle_id | fleet.vehicle | id | N:1 | FK | Breakdown ? Vehicle |
| fleet.breakdown | lesson_id | training.lesson | id | N:1 | ID match | Breakdown ? Lesson |
| fleet.breakdown | photo_path | common.stored_file | file_path | N:1 | Possible file match | Breakdown ? StoredFile |
| fleet.fuel_log | vehicle_id | fleet.vehicle | id | N:1 | FK | FuelLog ? Vehicle |
| fleet.fuel_log | receipt_path | common.stored_file | file_path | N:1 | Possible file match | FuelLog ? StoredFile |
| fleet.service_record | vehicle_id | fleet.vehicle | id | N:1 | FK | ServiceRecord ? Vehicle |
| fleet.service_record | breakdown_id | fleet.breakdown | id | N:1 | ID match | ServiceRecord ? Breakdown |
| fleet.service_record | bill_path | common.stored_file | file_path | N:1 | Possible file match | ServiceRecord ? StoredFile |
| fleet.traffic_fine | vehicle_id | fleet.vehicle | id | N:1 | FK | TrafficFine ? Vehicle |
| fleet.traffic_fine | usage_log_id | fleet.vehicle_usage_log | id | N:1 | ID match | TrafficFine ? VehicleUsageLog |
| fleet.traffic_fine | instructor_id | training.instructor | id | N:1 | ID match | TrafficFine ? Instructor |
| fleet.traffic_fine | learner_id | learner.learner | id | N:1 | ID match | TrafficFine ? Learner |
| fleet.traffic_fine | file_path | common.stored_file | file_path | N:1 | Possible file match | TrafficFine ? StoredFile |
| fleet.vehicle | photo_path | common.stored_file | file_path | N:1 | Possible file match | Vehicle ? StoredFile |
| fleet.vehicle_document | vehicle_id | fleet.vehicle | id | N:1 | FK | VehicleDocument ? Vehicle |
| fleet.vehicle_document | file_path | common.stored_file | file_path | N:1 | Possible file match | VehicleDocument ? StoredFile |
| fleet.vehicle_monthly_cost | vehicle_id | fleet.vehicle | id | N:1 | ID match | VehicleMonthlyCost ? Vehicle |
| fleet.vehicle_usage_log | vehicle_id | fleet.vehicle | id | N:1 | ID match | VehicleUsageLog ? Vehicle |
| fleet.vehicle_usage_log | lesson_id | training.lesson | id | N:1 | ID match | VehicleUsageLog ? Lesson |
| fleet.vehicle_usage_log | instructor_id | training.instructor | id | N:1 | ID match | VehicleUsageLog ? Instructor |
| fleet.vehicle_usage_log | learner_id | learner.learner | id | N:1 | ID match | VehicleUsageLog ? Learner |
| learner.course | next_course_code | learner.course | code | N:1 | Code match | Course ? Course |
| learner.enquiry | course_code | learner.course | code | N:1 | Code match | Enquiry ? Course |
| learner.enquiry | trial_lesson_id | training.lesson | id | N:1 | ID match | Enquiry ? Lesson |
| learner.enquiry | learner_id | learner.learner | id | N:1 | ID match | Enquiry ? Learner |
| learner.enquiry_follow_up | enquiry_id | learner.enquiry | id | N:1 | FK | EnquiryFollowUp ? Enquiry |
| learner.enrolment | learner_id | learner.learner | id | N:1 | FK | Enrolment ? Learner |
| learner.enrolment | course_code | learner.course | code | N:1 | Code match | Enrolment ? Course |
| learner.enrolment | form_pdf_path | common.stored_file | file_path | N:1 | Possible file match | Enrolment ? StoredFile |
| learner.enrolment | signature_path | common.stored_file | file_path | N:1 | Possible file match | Enrolment ? StoredFile |
| learner.government_fee | licence_case_id | learner.licence_case | id | N:1 | FK | GovernmentFee ? LicenceCase |
| learner.government_fee | learner_id | learner.learner | id | N:1 | FK | GovernmentFee ? Learner |
| learner.learner | enquiry_id | learner.enquiry | id | N:1 | FK | Learner ? Enquiry |
| learner.learner | auth_user_id | public.users | id | N:1 | Cross-database ID | Learner ? User |
| learner.learner | photo_path | common.stored_file | file_path | N:1 | Possible file match | Learner ? StoredFile |
| learner.learner | current_enrolment_id | learner.enrolment | id | N:1 | ID match | Learner ? Enrolment |
| learner.learner | current_course_code | learner.course | code | N:1 | Code match | Learner ? Course |
| learner.learner_document | learner_id | learner.learner | id | N:1 | FK | LearnerDocument ? Learner |
| learner.learner_document | file_path | common.stored_file | file_path | N:1 | Possible file match | LearnerDocument ? StoredFile |
| learner.licence_case | learner_id | learner.learner | id | N:1 | FK | LicenceCase ? Learner |
| learner.licence_case | enrolment_id | learner.enrolment | id | N:1 | ID match | LicenceCase ? Enrolment |
| learner.licence_case | test_vehicle_id | fleet.vehicle | id | N:1 | ID match | LicenceCase ? Vehicle |
| learner.licence_stage_log | licence_case_id | learner.licence_case | id | N:1 | FK | LicenceStageLog ? LicenceCase |
| learner.licence_stage_log | learner_id | learner.learner | id | N:1 | ID match | LicenceStageLog ? Learner |
| learner.review | learner_id | learner.learner | id | N:1 | ID match | Review ? Learner |
| learner.review | offered_course_code | learner.course | code | N:1 | Code match | Review ? Course |
| learner.review | follow_up_enquiry_id | learner.enquiry | id | N:1 | ID match | Review ? Enquiry |
| learner.rto_test | licence_case_id | learner.licence_case | id | N:1 | FK | RtoTest ? LicenceCase |
| learner.rto_test | learner_id | learner.learner | id | N:1 | ID match | RtoTest ? Learner |
| learner.rto_test | vehicle_id | fleet.vehicle | id | N:1 | ID match | RtoTest ? Vehicle |
| learner.rto_test | test_lesson_id | training.lesson | id | N:1 | ID match | RtoTest ? Lesson |
| learner.scheduling_request | learner_id | learner.learner | id | N:1 | FK | SQL only ? Learner |
| training.bookable_vehicle | vehicle_id | fleet.vehicle | id | 1:1 | ID match | BookableVehicle ? Vehicle |
| training.calendar_hold | person_id | learner.learner | id | N:1 | When person_type = LEARNER | CalendarHold ? Learner |
| training.calendar_hold | person_id | training.instructor | id | N:1 | When person_type = INSTRUCTOR | CalendarHold ? Instructor |
| training.call_log | call_task_id | training.call_task | id | N:1 | FK | CallLog ? CallTask |
| training.call_log | lesson_id | training.lesson | id | N:1 | ID match | CallLog ? Lesson |
| training.call_task | lesson_id | training.lesson | id | N:1 | FK | CallTask ? Lesson |
| training.call_task | learner_id | learner.learner | id | N:1 | ID match | CallTask ? Learner |
| training.call_task | enquiry_id | learner.enquiry | id | N:1 | ID match | CallTask ? Enquiry |
| training.class_booking | session_id | training.class_session | id | N:1 | FK | ClassBooking ? ClassSession |
| training.class_booking | package_id | training.lesson_package | id | N:1 | ID match | ClassBooking ? LessonPackage |
| training.class_booking | learner_id | learner.learner | id | N:1 | ID match | ClassBooking ? Learner |
| training.class_session | teacher_instructor_id | training.instructor | id | N:1 | ID match | ClassSession ? Instructor |
| training.instructor_leave | instructor_id | training.instructor | id | N:1 | FK | InstructorLeave ? Instructor |
| training.instructor_rate | instructor_id | training.instructor | id | N:1 | FK | InstructorRate ? Instructor |
| training.instructor_shift | instructor_id | training.instructor | id | N:1 | FK | InstructorShift ? Instructor |
| training.learner_skill | learner_id | learner.learner | id | N:1 | ID match | LearnerSkill ? Learner |
| training.learner_skill | vehicle_type, skill_code | training.skill | vehicle_type, code | N:1 | Composite match | LearnerSkill ? Skill |
| training.lesson | package_id | training.lesson_package | id | N:1 | FK | Lesson ? LessonPackage |
| training.lesson | enrolment_id | learner.enrolment | id | N:1 | ID match | Lesson ? Enrolment |
| training.lesson | enquiry_id | learner.enquiry | id | N:1 | ID match | Lesson ? Enquiry |
| training.lesson | rto_test_id | learner.rto_test | id | N:1 | ID match | Lesson ? RtoTest |
| training.lesson | learner_id | learner.learner | id | N:1 | ID match | Lesson ? Learner |
| training.lesson | course_code | learner.course | code | N:1 | Code match | Lesson ? Course |
| training.lesson | instructor_id | training.instructor | id | N:1 | FK | Lesson ? Instructor |
| training.lesson | vehicle_id | fleet.vehicle | id | N:1 | ID match | Lesson ? Vehicle |
| training.lesson | vehicle_id | training.bookable_vehicle | vehicle_id | N:1 | Scheduler copy | Lesson ? BookableVehicle |
| training.lesson | moved_from_lesson_id | training.lesson | id | N:1 | ID match | Lesson ? Lesson |
| training.lesson_change_log | lesson_id | training.lesson | id | N:1 | FK | LessonChangeLog ? Lesson |
| training.lesson_feedback | lesson_id | training.lesson | id | 1:1 | ID match | LessonFeedback ? Lesson |
| training.lesson_feedback | learner_id | learner.learner | id | N:1 | ID match | LessonFeedback ? Learner |
| training.lesson_feedback | instructor_id | training.instructor | id | N:1 | ID match | LessonFeedback ? Instructor |
| training.lesson_note | lesson_id | training.lesson | id | 1:1 | ID match | LessonNote ? Lesson |
| training.lesson_note | learner_id | learner.learner | id | N:1 | ID match | LessonNote ? Learner |
| training.lesson_note | instructor_id | training.instructor | id | N:1 | ID match | LessonNote ? Instructor |
| training.lesson_package | enrolment_id | learner.enrolment | id | 1:1 | ID match | LessonPackage ? Enrolment |
| training.lesson_package | learner_id | learner.learner | id | N:1 | ID match | LessonPackage ? Learner |
| training.lesson_package | course_code | learner.course | code | N:1 | Code match | LessonPackage ? Course |
| training.lesson_package | usual_instructor_id | training.instructor | id | N:1 | ID match | LessonPackage ? Instructor |
| training.lesson_package | usual_vehicle_id | fleet.vehicle | id | N:1 | ID match | LessonPackage ? Vehicle |
| training.lesson_skill | lesson_note_id | training.lesson_note | id | N:1 | FK | LessonSkill ? LessonNote |
| training.lesson_skill | lesson_id | training.lesson | id | N:1 | ID match | LessonSkill ? Lesson |
| training.lesson_skill | learner_id | learner.learner | id | N:1 | ID match | LessonSkill ? Learner |
| training.lesson_skill | vehicle_type, skill_code | training.skill | vehicle_type, code | N:1 | Composite match | LessonSkill ? Skill |
| training.mock_answer | mock_test_id | training.mock_test | id | N:1 | FK | MockAnswer ? MockTest |
| training.mock_answer | question_id | training.question | id | N:1 | ID match | MockAnswer ? Question |
| training.mock_answer | picture_path | common.stored_file | file_path | N:1 | Possible file match | MockAnswer ? StoredFile |
| training.mock_test | learner_id | learner.learner | id | N:1 | ID match | MockTest ? Learner |
| training.progress_package_copy | enrolment_id | learner.enrolment | id | 1:1 | ID match | ProgressPackageCopy ? Enrolment |
| training.progress_package_copy | learner_id | learner.learner | id | N:1 | ID match | ProgressPackageCopy ? Learner |
| training.progress_package_copy | course_code | learner.course | code | N:1 | Code match | ProgressPackageCopy ? Course |
| training.question | picture_path | common.stored_file | file_path | N:1 | Possible file match | Question ? StoredFile |
| training.readiness | learner_id | learner.learner | id | N:1 | ID match | Readiness ? Learner |
| training.vehicle_block | vehicle_id | fleet.vehicle | id | N:1 | ID match | VehicleBlock ? Vehicle |
| public.email_tokens | user_id | public.users | id | N:1 | FK | EmailToken ? User |
| public.oauth_accounts | user_id | public.users | id | N:1 | FK | OAuthAccount ? User |
| public.refresh_tokens | user_id | public.users | id | N:1 | FK | RefreshToken ? User |
| public.user_roles | user_id | public.users | id | N:1 | FK | SQL only ? User |
| public.user_roles | role_id | public.roles | id | N:1 | FK | SQL only ? Role |

## Columns

| Table | Column | PostgreSQL type | Nullable | Key | Unique alone | Foreign key definition |
|---|---|---|---|---|---|---|
| common.notification | id | uuid | No | PK | Yes |  |
| common.notification | channel | text | No |  |  |  |
| common.notification | recipient_role | text | Yes |  |  |  |
| common.notification | recipient_name | text | Yes |  |  |  |
| common.notification | recipient_phone | text | Yes |  |  |  |
| common.notification | recipient_email | text | Yes |  |  |  |
| common.notification | template_code | text | No |  |  |  |
| common.notification | title | text | Yes |  |  |  |
| common.notification | body | text | No |  |  |  |
| common.notification | priority | text | No |  |  |  |
| common.notification | ref_type | text | Yes |  |  |  |
| common.notification | ref_id | uuid | Yes |  |  |  |
| common.notification | dedupe_key | text | No |  | Yes |  |
| common.notification | scheduled_for | timestamp with time zone | No |  |  |  |
| common.notification | status | text | No |  |  |  |
| common.notification | attempts | integer | No |  |  |  |
| common.notification | last_error | text | Yes |  |  |  |
| common.notification | sent_at | timestamp with time zone | Yes |  |  |  |
| common.notification | read_at | timestamp with time zone | Yes |  |  |  |
| common.notification | created_at | timestamp with time zone | No |  |  |  |
| common.notification | updated_at | timestamp with time zone | No |  |  |  |
| common.notification | created_by_email | text | Yes |  |  |  |
| common.notification | version | bigint | No |  |  |  |
| common.notification | next_attempt_at | timestamp with time zone | Yes |  |  |  |
| common.setting | id | uuid | No | PK | Yes |  |
| common.setting | setting_key | text | No |  | Yes |  |
| common.setting | setting_value | text | No |  |  |  |
| common.setting | description | text | Yes |  |  |  |
| common.setting | created_at | timestamp with time zone | No |  |  |  |
| common.setting | updated_at | timestamp with time zone | No |  |  |  |
| common.setting | created_by_email | text | Yes |  |  |  |
| common.setting | version | bigint | No |  |  |  |
| common.stored_file | id | uuid | No | PK | Yes |  |
| common.stored_file | file_path | text | No |  | Yes |  |
| common.stored_file | category | text | No |  |  |  |
| common.stored_file | file_name | text | No |  |  |  |
| common.stored_file | mime_type | text | No |  |  |  |
| common.stored_file | expected_size_bytes | bigint | No |  |  |  |
| common.stored_file | actual_size_bytes | bigint | Yes |  |  |  |
| common.stored_file | uploaded_by_email | text | Yes |  |  |  |
| common.stored_file | uploaded_at | timestamp with time zone | Yes |  |  |  |
| common.stored_file | used_by | text | Yes |  |  |  |
| common.stored_file | used_at | timestamp with time zone | Yes |  |  |  |
| common.stored_file | status | text | No |  |  |  |
| common.stored_file | created_at | timestamp with time zone | No |  |  |  |
| common.stored_file | updated_at | timestamp with time zone | No |  |  |  |
| common.stored_file | created_by_email | text | Yes |  |  |  |
| common.stored_file | version | bigint | No |  |  |  |
| finance.credit_note | id | uuid | No | PK | Yes |  |
| finance.credit_note | created_at | timestamp with time zone | No |  |  |  |
| finance.credit_note | updated_at | timestamp with time zone | No |  |  |  |
| finance.credit_note | created_by_email | text | Yes |  |  |  |
| finance.credit_note | version | bigint | No |  |  |  |
| finance.credit_note | credit_note_no | text | No |  | Yes |  |
| finance.credit_note | learner_id | uuid | No |  |  |  |
| finance.credit_note | invoice_id | uuid | No |  |  | FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id) |
| finance.credit_note | invoice_no | text | Yes |  |  |  |
| finance.credit_note | issued_on | date | No |  |  |  |
| finance.credit_note | amount | numeric(12,2) | No |  |  |  |
| finance.credit_note | taxable_amount | numeric(12,2) | No |  |  |  |
| finance.credit_note | cgst_amount | numeric(12,2) | No |  |  |  |
| finance.credit_note | sgst_amount | numeric(12,2) | No |  |  |  |
| finance.credit_note | government_fee_amount | numeric(12,2) | No |  |  |  |
| finance.credit_note | reason | text | No |  |  |  |
| finance.daily_course_summary | id | uuid | No | PK | Yes |  |
| finance.daily_course_summary | created_at | timestamp with time zone | No |  |  |  |
| finance.daily_course_summary | updated_at | timestamp with time zone | No |  |  |  |
| finance.daily_course_summary | created_by_email | text | Yes |  |  |  |
| finance.daily_course_summary | version | bigint | No |  |  |  |
| finance.daily_course_summary | summary_on | date | No |  |  |  |
| finance.daily_course_summary | course_code | text | No |  |  |  |
| finance.daily_course_summary | course_name | text | No |  |  |  |
| finance.daily_course_summary | income_type | text | No |  |  |  |
| finance.daily_course_summary | enrolments | integer | No |  |  |  |
| finance.daily_course_summary | billed_net | numeric(12,2) | No |  |  |  |
| finance.daily_summary | id | uuid | No | PK | Yes |  |
| finance.daily_summary | created_at | timestamp with time zone | No |  |  |  |
| finance.daily_summary | updated_at | timestamp with time zone | No |  |  |  |
| finance.daily_summary | created_by_email | text | Yes |  |  |  |
| finance.daily_summary | version | bigint | No |  |  |  |
| finance.daily_summary | summary_on | date | No |  | Yes |  |
| finance.daily_summary | enquiries | integer | No |  |  |  |
| finance.daily_summary | enquiries_converted | integer | No |  |  |  |
| finance.daily_summary | enrolments | integer | No |  |  |  |
| finance.daily_summary | lessons_completed | integer | No |  |  |  |
| finance.daily_summary | lessons_late_cancelled | integer | No |  |  |  |
| finance.daily_summary | lessons_no_show | integer | No |  |  |  |
| finance.daily_summary | billed_net | numeric(12,2) | No |  |  |  |
| finance.daily_summary | gst_billed | numeric(12,2) | No |  |  |  |
| finance.daily_summary | government_fees_billed | numeric(12,2) | No |  |  |  |
| finance.daily_summary | received_cash | numeric(12,2) | No |  |  |  |
| finance.daily_summary | received_card | numeric(12,2) | No |  |  |  |
| finance.daily_summary | received_upi | numeric(12,2) | No |  |  |  |
| finance.daily_summary | refunds | numeric(12,2) | No |  |  |  |
| finance.daily_summary | expenses | numeric(12,2) | No |  |  |  |
| finance.daily_summary | breakdowns | integer | No |  |  |  |
| finance.daily_summary | first_tests_taken | integer | No |  |  |  |
| finance.daily_summary | first_tests_passed | integer | No |  |  |  |
| finance.expense | id | uuid | No | PK | Yes |  |
| finance.expense | created_at | timestamp with time zone | No |  |  |  |
| finance.expense | updated_at | timestamp with time zone | No |  |  |  |
| finance.expense | created_by_email | text | Yes |  |  |  |
| finance.expense | version | bigint | No |  |  |  |
| finance.expense | expense_on | date | No |  |  |  |
| finance.expense | category | text | No |  |  |  |
| finance.expense | description | text | Yes |  |  |  |
| finance.expense | amount | numeric(12,2) | No |  |  |  |
| finance.expense | vehicle_id | uuid | Yes |  |  |  |
| finance.expense | vehicle_code | text | Yes |  |  |  |
| finance.expense | mode | text | Yes |  |  |  |
| finance.expense | source_ref | text | Yes |  |  |  |
| finance.expense | bill_path | text | Yes |  |  |  |
| finance.instalment | id | uuid | No | PK | Yes |  |
| finance.instalment | created_at | timestamp with time zone | No |  |  |  |
| finance.instalment | updated_at | timestamp with time zone | No |  |  |  |
| finance.instalment | created_by_email | text | Yes |  |  |  |
| finance.instalment | version | bigint | No |  |  |  |
| finance.instalment | invoice_id | uuid | No |  |  | FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id) |
| finance.instalment | invoice_no | text | Yes |  |  |  |
| finance.instalment | learner_id | uuid | No |  |  |  |
| finance.instalment | learner_name | text | No |  |  |  |
| finance.instalment | learner_phone | text | Yes |  |  |  |
| finance.instalment | course_name | text | Yes |  |  |  |
| finance.instalment | instalment_no | integer | No |  |  |  |
| finance.instalment | label | text | No |  |  |  |
| finance.instalment | due_on | date | Yes |  |  |  |
| finance.instalment | due_before_test | boolean | No |  |  |  |
| finance.instalment | amount | numeric(12,2) | No |  |  |  |
| finance.instalment | paid_amount | numeric(12,2) | No |  |  |  |
| finance.instalment | status | text | No |  |  |  |
| finance.invoice | id | uuid | No | PK | Yes |  |
| finance.invoice | created_at | timestamp with time zone | No |  |  |  |
| finance.invoice | updated_at | timestamp with time zone | No |  |  |  |
| finance.invoice | created_by_email | text | Yes |  |  |  |
| finance.invoice | version | bigint | No |  |  |  |
| finance.invoice | invoice_no | text | Yes |  | Yes |  |
| finance.invoice | learner_id | uuid | No |  |  |  |
| finance.invoice | learner_name | text | No |  |  |  |
| finance.invoice | learner_phone | text | Yes |  |  |  |
| finance.invoice | learner_email | text | Yes |  |  |  |
| finance.invoice | learner_address | text | Yes |  |  |  |
| finance.invoice | enrolment_id | uuid | Yes |  |  |  |
| finance.invoice | course_code | text | Yes |  |  |  |
| finance.invoice | course_name | text | Yes |  |  |  |
| finance.invoice | school_name | text | No |  |  |  |
| finance.invoice | school_address | text | Yes |  |  |  |
| finance.invoice | school_gstin | text | Yes |  |  |  |
| finance.invoice | issued_on | date | Yes |  |  |  |
| finance.invoice | taxable_amount | numeric(12,2) | No |  |  |  |
| finance.invoice | cgst_amount | numeric(12,2) | No |  |  |  |
| finance.invoice | sgst_amount | numeric(12,2) | No |  |  |  |
| finance.invoice | school_fee_total | numeric(12,2) | No |  |  |  |
| finance.invoice | government_fee_total | numeric(12,2) | No |  |  |  |
| finance.invoice | grand_total | numeric(12,2) | No |  |  |  |
| finance.invoice | paid_amount | numeric(12,2) | No |  |  |  |
| finance.invoice | due_amount | numeric(12,2) | No |  |  |  |
| finance.invoice | status | text | No |  |  |  |
| finance.invoice | cancel_reason | text | Yes |  |  |  |
| finance.invoice | source_ref | text | No |  |  |  |
| finance.invoice | pdf_path | text | Yes |  |  |  |
| finance.invoice | replaces_invoice_id | uuid | Yes |  |  | FOREIGN KEY (replaces_invoice_id) REFERENCES finance.invoice(id) |
| finance.invoice | credited_amount | numeric(12,2) | No |  |  |  |
| finance.invoice_line | id | uuid | No | PK | Yes |  |
| finance.invoice_line | created_at | timestamp with time zone | No |  |  |  |
| finance.invoice_line | updated_at | timestamp with time zone | No |  |  |  |
| finance.invoice_line | created_by_email | text | Yes |  |  |  |
| finance.invoice_line | version | bigint | No |  |  |  |
| finance.invoice_line | invoice_id | uuid | No |  |  | FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id) |
| finance.invoice_line | invoice_no | text | Yes |  |  |  |
| finance.invoice_line | issued_on | date | Yes |  |  |  |
| finance.invoice_line | invoice_status | text | No |  |  |  |
| finance.invoice_line | learner_id | uuid | No |  |  |  |
| finance.invoice_line | course_code | text | Yes |  |  |  |
| finance.invoice_line | course_name | text | Yes |  |  |  |
| finance.invoice_line | income_type | text | No |  |  |  |
| finance.invoice_line | description | text | No |  |  |  |
| finance.invoice_line | tax_code | text | Yes |  |  |  |
| finance.invoice_line | quantity | integer | No |  |  |  |
| finance.invoice_line | unit_price | numeric(12,2) | No |  |  |  |
| finance.invoice_line | taxable_amount | numeric(12,2) | No |  |  |  |
| finance.invoice_line | gst_rate_percent | numeric(5,2) | No |  |  |  |
| finance.invoice_line | gst_amount | numeric(12,2) | No |  |  |  |
| finance.invoice_line | line_total | numeric(12,2) | No |  |  |  |
| finance.invoice_line | lesson_id | uuid | Yes |  |  |  |
| finance.invoice_line | cgst_amount | numeric(12,2) | No |  |  |  |
| finance.invoice_line | sgst_amount | numeric(12,2) | No |  |  |  |
| finance.learner_account | id | uuid | No | PK | Yes |  |
| finance.learner_account | created_at | timestamp with time zone | No |  |  |  |
| finance.learner_account | updated_at | timestamp with time zone | No |  |  |  |
| finance.learner_account | created_by_email | text | Yes |  |  |  |
| finance.learner_account | version | bigint | No |  |  |  |
| finance.learner_account | learner_id | uuid | No |  | Yes |  |
| finance.learner_account | learner_name | text | No |  |  |  |
| finance.learner_account | learner_phone | text | Yes |  |  |  |
| finance.learner_account | learner_email | text | Yes |  |  |  |
| finance.learner_account | parent_email | text | Yes |  |  |  |
| finance.learner_account | parent_can_view | boolean | No |  |  |  |
| finance.learner_account | course_name | text | Yes |  |  |  |
| finance.learner_account | total_billed | numeric(12,2) | No |  |  |  |
| finance.learner_account | total_paid | numeric(12,2) | No |  |  |  |
| finance.learner_account | total_due | numeric(12,2) | No |  |  |  |
| finance.learner_account | overdue_amount | numeric(12,2) | No |  |  |  |
| finance.learner_account | next_due_on | date | Yes |  |  |  |
| finance.learner_account | last_payment_at | timestamp with time zone | Yes |  |  |  |
| finance.learner_account | needs_settlement | boolean | No |  |  |  |
| finance.number_series | id | uuid | No | PK | Yes |  |
| finance.number_series | created_at | timestamp with time zone | No |  |  |  |
| finance.number_series | updated_at | timestamp with time zone | No |  |  |  |
| finance.number_series | created_by_email | text | Yes |  |  |  |
| finance.number_series | version | bigint | No |  |  |  |
| finance.number_series | series_key | text | No |  | Yes |  |
| finance.number_series | prefix | text | No |  |  |  |
| finance.number_series | last_number | integer | No |  |  |  |
| finance.payment | id | uuid | No | PK | Yes |  |
| finance.payment | created_at | timestamp with time zone | No |  |  |  |
| finance.payment | updated_at | timestamp with time zone | No |  |  |  |
| finance.payment | created_by_email | text | Yes |  |  |  |
| finance.payment | version | bigint | No |  |  |  |
| finance.payment | receipt_no | text | No |  | Yes |  |
| finance.payment | invoice_id | uuid | No |  |  | FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id) |
| finance.payment | invoice_no | text | No |  |  |  |
| finance.payment | learner_id | uuid | No |  |  |  |
| finance.payment | learner_name | text | No |  |  |  |
| finance.payment | course_code | text | Yes |  |  |  |
| finance.payment | entry_type | text | No |  |  |  |
| finance.payment | amount | numeric(12,2) | No |  |  |  |
| finance.payment | mode | text | No |  |  |  |
| finance.payment | reference_no | text | Yes |  |  |  |
| finance.payment | paid_at | timestamp with time zone | No |  |  |  |
| finance.payment | received_by_email | text | No |  |  |  |
| finance.payment | reverses_payment_id | uuid | Yes |  |  |  |
| finance.payment | request_key | text | No |  | Yes |  |
| finance.payment | note | text | Yes |  |  |  |
| finance.payment | receipt_path | text | Yes |  |  |  |
| finance.payroll | id | uuid | No | PK | Yes |  |
| finance.payroll | created_at | timestamp with time zone | No |  |  |  |
| finance.payroll | updated_at | timestamp with time zone | No |  |  |  |
| finance.payroll | created_by_email | text | Yes |  |  |  |
| finance.payroll | version | bigint | No |  |  |  |
| finance.payroll | instructor_id | uuid | No |  |  |  |
| finance.payroll | instructor_name | text | No |  |  |  |
| finance.payroll | month | date | No |  |  |  |
| finance.payroll | lessons_count | integer | No |  |  |  |
| finance.payroll | total_minutes | integer | No |  |  |  |
| finance.payroll | gross_amount | numeric(12,2) | No |  |  |  |
| finance.payroll | addition_amount | numeric(12,2) | No |  |  |  |
| finance.payroll | deduction_amount | numeric(12,2) | No |  |  |  |
| finance.payroll | adjustment_note | text | Yes |  |  |  |
| finance.payroll | net_amount | numeric(12,2) | No |  |  |  |
| finance.payroll | status | text | No |  |  |  |
| finance.payroll | paid_on | date | Yes |  |  |  |
| finance.payroll | payment_mode | text | Yes |  |  |  |
| finance.payroll | payment_ref | text | Yes |  |  |  |
| finance.processed_lesson | lesson_id | uuid | No | PK | Yes |  |
| finance.processed_lesson | outcome | text | No |  |  |  |
| finance.processed_lesson | taught_on | date | No |  |  |  |
| finance.processed_lesson | processed_at | timestamp with time zone | No |  |  |  |
| finance.report_share | id | uuid | No | PK | Yes |  |
| finance.report_share | created_at | timestamp with time zone | No |  |  |  |
| finance.report_share | updated_at | timestamp with time zone | No |  |  |  |
| finance.report_share | created_by_email | text | Yes |  |  |  |
| finance.report_share | version | bigint | No |  |  |  |
| finance.report_share | title | text | No |  |  |  |
| finance.report_share | report_type | text | No |  |  |  |
| finance.report_share | period_from | date | No |  |  |  |
| finance.report_share | period_to | date | No |  |  |  |
| finance.report_share | token_hash | text | No |  | Yes |  |
| finance.report_share | report_data | jsonb | No |  |  |  |
| finance.report_share | expires_at | timestamp with time zone | No |  |  |  |
| finance.report_share | revoked_at | timestamp with time zone | Yes |  |  |  |
| finance.report_share | view_count | integer | No |  |  |  |
| finance.teaching_entry | id | uuid | No | PK | Yes |  |
| finance.teaching_entry | created_at | timestamp with time zone | No |  |  |  |
| finance.teaching_entry | updated_at | timestamp with time zone | No |  |  |  |
| finance.teaching_entry | created_by_email | text | Yes |  |  |  |
| finance.teaching_entry | version | bigint | No |  |  |  |
| finance.teaching_entry | lesson_id | uuid | No |  | Yes |  |
| finance.teaching_entry | lesson_no | text | No |  |  |  |
| finance.teaching_entry | instructor_id | uuid | No |  |  |  |
| finance.teaching_entry | instructor_name | text | No |  |  |  |
| finance.teaching_entry | instructor_email | text | Yes |  |  |  |
| finance.teaching_entry | taught_on | date | No |  |  |  |
| finance.teaching_entry | minutes | integer | No |  |  |  |
| finance.teaching_entry | hourly_rate | numeric(12,2) | No |  |  |  |
| finance.teaching_entry | amount | numeric(12,2) | No |  |  |  |
| finance.teaching_entry | payroll_id | uuid | Yes |  |  |  |
| fleet.breakdown | id | uuid | No | PK | Yes |  |
| fleet.breakdown | created_at | timestamp with time zone | No |  |  |  |
| fleet.breakdown | updated_at | timestamp with time zone | No |  |  |  |
| fleet.breakdown | created_by_email | text | Yes |  |  |  |
| fleet.breakdown | version | bigint | No |  |  |  |
| fleet.breakdown | breakdown_no | text | No |  | Yes |  |
| fleet.breakdown | vehicle_id | uuid | No |  |  | FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id) |
| fleet.breakdown | vehicle_code | text | No |  |  |  |
| fleet.breakdown | lesson_id | uuid | Yes |  |  |  |
| fleet.breakdown | reported_at | timestamp with time zone | No |  |  |  |
| fleet.breakdown | reported_by_name | text | Yes |  |  |  |
| fleet.breakdown | reported_by_phone | text | Yes |  |  |  |
| fleet.breakdown | reported_by_email | text | Yes |  |  |  |
| fleet.breakdown | location | text | Yes |  |  |  |
| fleet.breakdown | problem | text | No |  |  |  |
| fleet.breakdown | photo_path | text | Yes |  |  |  |
| fleet.breakdown | blocked_until | timestamp with time zone | No |  |  |  |
| fleet.breakdown | status | text | No |  |  |  |
| fleet.breakdown | acknowledged_by_email | text | Yes |  |  |  |
| fleet.breakdown | acknowledged_at | timestamp with time zone | Yes |  |  |  |
| fleet.breakdown | lessons_affected | integer | No |  |  |  |
| fleet.breakdown | lessons_moved | integer | No |  |  |  |
| fleet.breakdown | lessons_pending | integer | No |  |  |  |
| fleet.breakdown | resolved_at | timestamp with time zone | Yes |  |  |  |
| fleet.breakdown | downtime_minutes | integer | Yes |  |  |  |
| fleet.breakdown | repair_cost | numeric(12,2) | Yes |  |  |  |
| fleet.breakdown | resolve_note | text | Yes |  |  |  |
| fleet.fuel_log | id | uuid | No | PK | Yes |  |
| fleet.fuel_log | created_at | timestamp with time zone | No |  |  |  |
| fleet.fuel_log | updated_at | timestamp with time zone | No |  |  |  |
| fleet.fuel_log | created_by_email | text | Yes |  |  |  |
| fleet.fuel_log | version | bigint | No |  |  |  |
| fleet.fuel_log | vehicle_id | uuid | No |  |  | FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id) |
| fleet.fuel_log | vehicle_code | text | No |  |  |  |
| fleet.fuel_log | filled_at | timestamp with time zone | No |  |  |  |
| fleet.fuel_log | quantity | numeric(8,2) | No |  |  |  |
| fleet.fuel_log | quantity_unit | text | No |  |  |  |
| fleet.fuel_log | amount | numeric(12,2) | No |  |  |  |
| fleet.fuel_log | odometer_km | integer | No |  |  |  |
| fleet.fuel_log | km_since_last | integer | Yes |  |  |  |
| fleet.fuel_log | filled_by_name | text | Yes |  |  |  |
| fleet.fuel_log | filled_by_email | text | Yes |  |  |  |
| fleet.fuel_log | receipt_path | text | Yes |  |  |  |
| fleet.service_record | id | uuid | No | PK | Yes |  |
| fleet.service_record | created_at | timestamp with time zone | No |  |  |  |
| fleet.service_record | updated_at | timestamp with time zone | No |  |  |  |
| fleet.service_record | created_by_email | text | Yes |  |  |  |
| fleet.service_record | version | bigint | No |  |  |  |
| fleet.service_record | vehicle_id | uuid | No |  |  | FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id) |
| fleet.service_record | vehicle_code | text | No |  |  |  |
| fleet.service_record | service_type | text | No |  |  |  |
| fleet.service_record | breakdown_id | uuid | Yes |  |  |  |
| fleet.service_record | status | text | No |  |  |  |
| fleet.service_record | garage_name | text | Yes |  |  |  |
| fleet.service_record | garage_phone | text | Yes |  |  |  |
| fleet.service_record | planned_from | timestamp with time zone | No |  |  |  |
| fleet.service_record | planned_to | timestamp with time zone | No |  |  |  |
| fleet.service_record | actual_in_at | timestamp with time zone | Yes |  |  |  |
| fleet.service_record | actual_out_at | timestamp with time zone | Yes |  |  |  |
| fleet.service_record | odometer_km | integer | Yes |  |  |  |
| fleet.service_record | work_done | text | Yes |  |  |  |
| fleet.service_record | cost | numeric(12,2) | Yes |  |  |  |
| fleet.service_record | bill_path | text | Yes |  |  |  |
| fleet.service_record | next_service_on | date | Yes |  |  |  |
| fleet.service_record | next_service_km | integer | Yes |  |  |  |
| fleet.traffic_fine | id | uuid | No | PK | Yes |  |
| fleet.traffic_fine | created_at | timestamp with time zone | No |  |  |  |
| fleet.traffic_fine | updated_at | timestamp with time zone | No |  |  |  |
| fleet.traffic_fine | created_by_email | text | Yes |  |  |  |
| fleet.traffic_fine | version | bigint | No |  |  |  |
| fleet.traffic_fine | challan_no | text | No |  | Yes |  |
| fleet.traffic_fine | vehicle_id | uuid | No |  |  | FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id) |
| fleet.traffic_fine | vehicle_code | text | No |  |  |  |
| fleet.traffic_fine | registration_no | text | No |  |  |  |
| fleet.traffic_fine | offence | text | No |  |  |  |
| fleet.traffic_fine | offence_at | timestamp with time zone | No |  |  |  |
| fleet.traffic_fine | location | text | Yes |  |  |  |
| fleet.traffic_fine | amount | numeric(12,2) | No |  |  |  |
| fleet.traffic_fine | due_on | date | Yes |  |  |  |
| fleet.traffic_fine | trace_status | text | No |  |  |  |
| fleet.traffic_fine | usage_log_id | uuid | Yes |  |  |  |
| fleet.traffic_fine | lesson_no | text | Yes |  |  |  |
| fleet.traffic_fine | instructor_id | uuid | Yes |  |  |  |
| fleet.traffic_fine | instructor_name | text | Yes |  |  |  |
| fleet.traffic_fine | learner_id | uuid | Yes |  |  |  |
| fleet.traffic_fine | learner_name | text | Yes |  |  |  |
| fleet.traffic_fine | driver_name | text | Yes |  |  |  |
| fleet.traffic_fine | confirmed_by_email | text | Yes |  |  |  |
| fleet.traffic_fine | confirm_note | text | Yes |  |  |  |
| fleet.traffic_fine | payment_status | text | No |  |  |  |
| fleet.traffic_fine | paid_on | date | Yes |  |  |  |
| fleet.traffic_fine | file_path | text | Yes |  |  |  |
| fleet.vehicle | id | uuid | No | PK | Yes |  |
| fleet.vehicle | created_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle | updated_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle | created_by_email | text | Yes |  |  |  |
| fleet.vehicle | version | bigint | No |  |  |  |
| fleet.vehicle | code | text | No |  | Yes |  |
| fleet.vehicle | registration_no | text | No |  | Yes |  |
| fleet.vehicle | vehicle_type | text | No |  |  |  |
| fleet.vehicle | make | text | Yes |  |  |  |
| fleet.vehicle | model | text | Yes |  |  |  |
| fleet.vehicle | manufacture_year | integer | Yes |  |  |  |
| fleet.vehicle | fuel_type | text | No |  |  |  |
| fleet.vehicle | transmission | text | Yes |  |  |  |
| fleet.vehicle | dual_control | boolean | No |  |  |  |
| fleet.vehicle | chassis_no | text | Yes |  |  |  |
| fleet.vehicle | engine_no | text | Yes |  |  |  |
| fleet.vehicle | registered_on | date | Yes |  |  |  |
| fleet.vehicle | odometer_km | integer | No |  |  |  |
| fleet.vehicle | status | text | No |  |  |  |
| fleet.vehicle | status_note | text | Yes |  |  |  |
| fleet.vehicle | insurance_expires_on | date | Yes |  |  |  |
| fleet.vehicle | puc_expires_on | date | Yes |  |  |  |
| fleet.vehicle | fitness_expires_on | date | Yes |  |  |  |
| fleet.vehicle | next_paper_expiry_on | date | Yes |  |  |  |
| fleet.vehicle | next_service_on | date | Yes |  |  |  |
| fleet.vehicle | next_service_km | integer | Yes |  |  |  |
| fleet.vehicle | last_service_on | date | Yes |  |  |  |
| fleet.vehicle | breakdown_count | integer | No |  |  |  |
| fleet.vehicle | photo_path | text | Yes |  |  |  |
| fleet.vehicle_document | id | uuid | No | PK | Yes |  |
| fleet.vehicle_document | created_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_document | updated_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_document | created_by_email | text | Yes |  |  |  |
| fleet.vehicle_document | version | bigint | No |  |  |  |
| fleet.vehicle_document | vehicle_id | uuid | No |  |  | FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id) |
| fleet.vehicle_document | vehicle_code | text | No |  |  |  |
| fleet.vehicle_document | registration_no | text | Yes |  |  |  |
| fleet.vehicle_document | doc_type | text | No |  |  |  |
| fleet.vehicle_document | document_no | text | Yes |  |  |  |
| fleet.vehicle_document | issuer | text | Yes |  |  |  |
| fleet.vehicle_document | issued_on | date | Yes |  |  |  |
| fleet.vehicle_document | expires_on | date | Yes |  |  |  |
| fleet.vehicle_document | cost | numeric(12,2) | Yes |  |  |  |
| fleet.vehicle_document | file_path | text | Yes |  |  |  |
| fleet.vehicle_document | is_current | boolean | No |  |  |  |
| fleet.vehicle_monthly_cost | id | uuid | No | PK | Yes |  |
| fleet.vehicle_monthly_cost | created_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_monthly_cost | updated_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_monthly_cost | created_by_email | text | Yes |  |  |  |
| fleet.vehicle_monthly_cost | version | bigint | No |  |  |  |
| fleet.vehicle_monthly_cost | vehicle_id | uuid | No |  |  |  |
| fleet.vehicle_monthly_cost | vehicle_code | text | No |  |  |  |
| fleet.vehicle_monthly_cost | vehicle_type | text | No |  |  |  |
| fleet.vehicle_monthly_cost | month | date | No |  |  |  |
| fleet.vehicle_monthly_cost | fuel_cost | numeric(12,2) | No |  |  |  |
| fleet.vehicle_monthly_cost | service_cost | numeric(12,2) | No |  |  |  |
| fleet.vehicle_monthly_cost | paper_cost | numeric(12,2) | No |  |  |  |
| fleet.vehicle_monthly_cost | fine_cost | numeric(12,2) | No |  |  |  |
| fleet.vehicle_monthly_cost | total_cost | numeric(12,2) | No |  |  |  |
| fleet.vehicle_monthly_cost | km_run | integer | No |  |  |  |
| fleet.vehicle_monthly_cost | lessons_count | integer | No |  |  |  |
| fleet.vehicle_monthly_cost | breakdown_count | integer | No |  |  |  |
| fleet.vehicle_monthly_cost | downtime_minutes | integer | No |  |  |  |
| fleet.vehicle_usage_log | id | uuid | No | PK | Yes |  |
| fleet.vehicle_usage_log | created_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_usage_log | updated_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_usage_log | created_by_email | text | Yes |  |  |  |
| fleet.vehicle_usage_log | version | bigint | No |  |  |  |
| fleet.vehicle_usage_log | vehicle_id | uuid | No |  |  |  |
| fleet.vehicle_usage_log | vehicle_code | text | No |  |  |  |
| fleet.vehicle_usage_log | registration_no | text | No |  |  |  |
| fleet.vehicle_usage_log | purpose | text | No |  |  |  |
| fleet.vehicle_usage_log | from_at | timestamp with time zone | No |  |  |  |
| fleet.vehicle_usage_log | to_at | timestamp with time zone | Yes |  |  |  |
| fleet.vehicle_usage_log | lesson_id | uuid | Yes |  |  |  |
| fleet.vehicle_usage_log | lesson_no | text | Yes |  |  |  |
| fleet.vehicle_usage_log | instructor_id | uuid | Yes |  |  |  |
| fleet.vehicle_usage_log | instructor_name | text | Yes |  |  |  |
| fleet.vehicle_usage_log | learner_id | uuid | Yes |  |  |  |
| fleet.vehicle_usage_log | learner_name | text | Yes |  |  |  |
| fleet.vehicle_usage_log | other_driver_name | text | Yes |  |  |  |
| fleet.vehicle_usage_log | start_km | integer | Yes |  |  |  |
| fleet.vehicle_usage_log | end_km | integer | Yes |  |  |  |
| learner.course | id | uuid | No | PK | Yes |  |
| learner.course | code | text | No |  | Yes |  |
| learner.course | name | text | No |  |  |  |
| learner.course | vehicle_type | text | No |  |  |  |
| learner.course | pricing_type | text | No |  |  |  |
| learner.course | price | numeric(12,2) | No |  |  |  |
| learner.course | driving_lessons | integer | No |  |  |  |
| learner.course | lesson_minutes | integer | No |  |  |  |
| learner.course | simulator_sessions | integer | No |  |  |  |
| learner.course | includes_theory | boolean | No |  |  |  |
| learner.course | includes_road_signs | boolean | No |  |  |  |
| learner.course | includes_pickup | boolean | No |  |  |  |
| learner.course | includes_licence_help | boolean | No |  |  |  |
| learner.course | includes_test_car | boolean | No |  |  |  |
| learner.course | licence_service_amount | numeric(12,2) | No |  |  |  |
| learner.course | extra_lesson_price | numeric(12,2) | Yes |  |  |  |
| learner.course | min_age | integer | No |  |  |  |
| learner.course | next_course_code | text | Yes |  |  |  |
| learner.course | active | boolean | No |  |  |  |
| learner.course | created_at | timestamp with time zone | No |  |  |  |
| learner.course | updated_at | timestamp with time zone | No |  |  |  |
| learner.course | created_by_email | text | Yes |  |  |  |
| learner.course | version | bigint | No |  |  |  |
| learner.enquiry | id | uuid | No | PK | Yes |  |
| learner.enquiry | enquiry_no | text | No |  | Yes |  |
| learner.enquiry | full_name | text | No |  |  |  |
| learner.enquiry | phone | text | No |  |  |  |
| learner.enquiry | email | text | Yes |  |  |  |
| learner.enquiry | date_of_birth | date | Yes |  |  |  |
| learner.enquiry | enquirer_name | text | Yes |  |  |  |
| learner.enquiry | enquirer_relation | text | Yes |  |  |  |
| learner.enquiry | enquirer_phone | text | Yes |  |  |  |
| learner.enquiry | source | text | No |  |  |  |
| learner.enquiry | vehicle_type | text | No |  |  |  |
| learner.enquiry | course_code | text | Yes |  |  |  |
| learner.enquiry | course_name | text | Yes |  |  |  |
| learner.enquiry | has_learner_licence | boolean | No |  |  |  |
| learner.enquiry | preferred_days | text[] | Yes |  |  |  |
| learner.enquiry | preferred_time_from | time without time zone | Yes |  |  |  |
| learner.enquiry | preferred_time_to | time without time zone | Yes |  |  |  |
| learner.enquiry | pickup_required | boolean | No |  |  |  |
| learner.enquiry | pickup_address | text | Yes |  |  |  |
| learner.enquiry | pickup_area | text | Yes |  |  |  |
| learner.enquiry | pickup_lat | numeric(9,6) | Yes |  |  |  |
| learner.enquiry | pickup_lng | numeric(9,6) | Yes |  |  |  |
| learner.enquiry | wants_woman_instructor | boolean | No |  |  |  |
| learner.enquiry | trial_requested | boolean | No |  |  |  |
| learner.enquiry | trial_lesson_id | uuid | Yes |  |  |  |
| learner.enquiry | trial_at | timestamp with time zone | Yes |  |  |  |
| learner.enquiry | trial_instructor_name | text | Yes |  |  |  |
| learner.enquiry | trial_status | text | Yes |  |  |  |
| learner.enquiry | trial_feedback | text | Yes |  |  |  |
| learner.enquiry | status | text | No |  |  |  |
| learner.enquiry | lost_reason | text | Yes |  |  |  |
| learner.enquiry | next_follow_up_at | timestamp with time zone | Yes |  |  |  |
| learner.enquiry | last_note | text | Yes |  |  |  |
| learner.enquiry | assigned_to_email | text | Yes |  |  |  |
| learner.enquiry | learner_id | uuid | Yes |  |  |  |
| learner.enquiry | converted_at | timestamp with time zone | Yes |  |  |  |
| learner.enquiry | created_at | timestamp with time zone | No |  |  |  |
| learner.enquiry | updated_at | timestamp with time zone | No |  |  |  |
| learner.enquiry | created_by_email | text | Yes |  |  |  |
| learner.enquiry | version | bigint | No |  |  |  |
| learner.enquiry_follow_up | id | uuid | No | PK | Yes |  |
| learner.enquiry_follow_up | enquiry_id | uuid | No |  |  | FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry(id) |
| learner.enquiry_follow_up | channel | text | No |  |  |  |
| learner.enquiry_follow_up | note | text | No |  |  |  |
| learner.enquiry_follow_up | done_by_email | text | No |  |  |  |
| learner.enquiry_follow_up | done_at | timestamp with time zone | No |  |  |  |
| learner.enquiry_follow_up | next_follow_up_at | timestamp with time zone | Yes |  |  |  |
| learner.enquiry_follow_up | created_at | timestamp with time zone | No |  |  |  |
| learner.enquiry_follow_up | updated_at | timestamp with time zone | No |  |  |  |
| learner.enquiry_follow_up | created_by_email | text | Yes |  |  |  |
| learner.enquiry_follow_up | version | bigint | No |  |  |  |
| learner.enrolment | id | uuid | No | PK | Yes |  |
| learner.enrolment | enrolment_no | text | No |  | Yes |  |
| learner.enrolment | learner_id | uuid | No |  |  | FOREIGN KEY (learner_id) REFERENCES learner.learner(id) |
| learner.enrolment | learner_name | text | Yes |  |  |  |
| learner.enrolment | learner_phone | text | Yes |  |  |  |
| learner.enrolment | course_code | text | No |  |  |  |
| learner.enrolment | course_name | text | No |  |  |  |
| learner.enrolment | vehicle_type | text | No |  |  |  |
| learner.enrolment | lessons_count | integer | No |  |  |  |
| learner.enrolment | lesson_minutes | integer | No |  |  |  |
| learner.enrolment | simulator_sessions | integer | No |  |  |  |
| learner.enrolment | includes_licence_help | boolean | No |  |  |  |
| learner.enrolment | includes_test_car | boolean | No |  |  |  |
| learner.enrolment | licence_service_amount | numeric(12,2) | No |  |  |  |
| learner.enrolment | extra_lesson_price | numeric(12,2) | Yes |  |  |  |
| learner.enrolment | list_price | numeric(12,2) | No |  |  |  |
| learner.enrolment | discount_amount | numeric(12,2) | No |  |  |  |
| learner.enrolment | agreed_price | numeric(12,2) | No |  |  |  |
| learner.enrolment | form_version | text | Yes |  |  |  |
| learner.enrolment | form_pdf_path | text | Yes |  |  |  |
| learner.enrolment | signature_path | text | Yes |  |  |  |
| learner.enrolment | signed_by_name | text | Yes |  |  |  |
| learner.enrolment | signed_at | timestamp with time zone | Yes |  |  |  |
| learner.enrolment | signed_ip | text | Yes |  |  |  |
| learner.enrolment | form_token_hash | text | Yes |  |  |  |
| learner.enrolment | form_token_expires_at | timestamp with time zone | Yes |  |  |  |
| learner.enrolment | form_token_used_at | timestamp with time zone | Yes |  |  |  |
| learner.enrolment | status | text | No |  |  |  |
| learner.enrolment | activated_at | timestamp with time zone | Yes |  |  |  |
| learner.enrolment | cancelled_at | timestamp with time zone | Yes |  |  |  |
| learner.enrolment | cancel_reason | text | Yes |  |  |  |
| learner.enrolment | created_at | timestamp with time zone | No |  |  |  |
| learner.enrolment | updated_at | timestamp with time zone | No |  |  |  |
| learner.enrolment | created_by_email | text | Yes |  |  |  |
| learner.enrolment | version | bigint | No |  |  |  |
| learner.government_fee | id | uuid | No | PK | Yes |  |
| learner.government_fee | licence_case_id | uuid | No |  |  | FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id) |
| learner.government_fee | learner_id | uuid | No |  |  | FOREIGN KEY (learner_id) REFERENCES learner.learner(id) |
| learner.government_fee | description | text | No |  |  |  |
| learner.government_fee | amount | numeric(12,2) | No |  |  |  |
| learner.government_fee | paid_on | date | No |  |  |  |
| learner.government_fee | request_key | text | No |  | Yes |  |
| learner.government_fee | source_ref | text | No |  | Yes |  |
| learner.government_fee | created_at | timestamp with time zone | No |  |  |  |
| learner.government_fee | updated_at | timestamp with time zone | No |  |  |  |
| learner.government_fee | created_by_email | text | Yes |  |  |  |
| learner.government_fee | version | bigint | No |  |  |  |
| learner.learner | id | uuid | No | PK | Yes |  |
| learner.learner | learner_no | text | No |  | Yes |  |
| learner.learner | enquiry_id | uuid | Yes |  |  | FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry(id) |
| learner.learner | auth_user_id | text | Yes |  |  |  |
| learner.learner | full_name | text | No |  |  |  |
| learner.learner | phone | text | No |  |  |  |
| learner.learner | email | text | Yes |  |  |  |
| learner.learner | date_of_birth | date | No |  |  |  |
| learner.learner | gender | text | Yes |  |  |  |
| learner.learner | address | text | Yes |  |  |  |
| learner.learner | pickup_required | boolean | No |  |  |  |
| learner.learner | pickup_address | text | Yes |  |  |  |
| learner.learner | pickup_area | text | Yes |  |  |  |
| learner.learner | pickup_lat | numeric(9,6) | Yes |  |  |  |
| learner.learner | pickup_lng | numeric(9,6) | Yes |  |  |  |
| learner.learner | wants_woman_instructor | boolean | No |  |  |  |
| learner.learner | parent_name | text | Yes |  |  |  |
| learner.learner | parent_phone | text | Yes |  |  |  |
| learner.learner | parent_email | text | Yes |  |  |  |
| learner.learner | parent_can_view | boolean | No |  |  |  |
| learner.learner | photo_path | text | Yes |  |  |  |
| learner.learner | status | text | No |  |  |  |
| learner.learner | current_enrolment_id | uuid | Yes |  |  |  |
| learner.learner | current_course_code | text | Yes |  |  |  |
| learner.learner | current_course_name | text | Yes |  |  |  |
| learner.learner | lessons_total | integer | No |  |  |  |
| learner.learner | lessons_used | integer | No |  |  |  |
| learner.learner | lessons_remaining | integer | No |  |  |  |
| learner.learner | fee_due | numeric(12,2) | No |  |  |  |
| learner.learner | licence_stage | text | Yes |  |  |  |
| learner.learner | ll_expires_on | date | Yes |  |  |  |
| learner.learner | documents_complete | boolean | No |  |  |  |
| learner.learner | created_at | timestamp with time zone | No |  |  |  |
| learner.learner | updated_at | timestamp with time zone | No |  |  |  |
| learner.learner | created_by_email | text | Yes |  |  |  |
| learner.learner | version | bigint | No |  |  |  |
| learner.learner | has_learner_licence | boolean | No |  |  |  |
| learner.learner | preferred_days | text[] | Yes |  |  |  |
| learner.learner | preferred_time_from | time without time zone | Yes |  |  |  |
| learner.learner | preferred_time_to | time without time zone | Yes |  |  |  |
| learner.learner_document | id | uuid | No | PK | Yes |  |
| learner.learner_document | learner_id | uuid | No |  |  | FOREIGN KEY (learner_id) REFERENCES learner.learner(id) |
| learner.learner_document | learner_name | text | Yes |  |  |  |
| learner.learner_document | doc_type | text | No |  |  |  |
| learner.learner_document | id_last_four | text | Yes |  |  |  |
| learner.learner_document | file_path | text | No |  |  |  |
| learner.learner_document | file_name | text | No |  |  |  |
| learner.learner_document | mime_type | text | No |  |  |  |
| learner.learner_document | status | text | No |  |  |  |
| learner.learner_document | reject_reason | text | Yes |  |  |  |
| learner.learner_document | verified_by_email | text | Yes |  |  |  |
| learner.learner_document | verified_at | timestamp with time zone | Yes |  |  |  |
| learner.learner_document | created_at | timestamp with time zone | No |  |  |  |
| learner.learner_document | updated_at | timestamp with time zone | No |  |  |  |
| learner.learner_document | created_by_email | text | Yes |  |  |  |
| learner.learner_document | version | bigint | No |  |  |  |
| learner.licence_case | id | uuid | No | PK | Yes |  |
| learner.licence_case | learner_id | uuid | No |  |  | FOREIGN KEY (learner_id) REFERENCES learner.learner(id) |
| learner.licence_case | enrolment_id | uuid | Yes |  |  |  |
| learner.licence_case | learner_name | text | Yes |  |  |  |
| learner.licence_case | learner_phone | text | Yes |  |  |  |
| learner.licence_case | learner_email | text | Yes |  |  |  |
| learner.licence_case | course_name | text | Yes |  |  |  |
| learner.licence_case | vehicle_type | text | No |  |  |  |
| learner.licence_case | handled_by | text | No |  |  |  |
| learner.licence_case | stage | text | No |  |  |  |
| learner.licence_case | missing_documents | text[] | Yes |  |  |  |
| learner.licence_case | ll_application_no | text | Yes |  |  |  |
| learner.licence_case | ll_test_at | timestamp with time zone | Yes |  |  |  |
| learner.licence_case | ll_number | text | Yes |  |  |  |
| learner.licence_case | ll_issued_on | date | Yes |  |  |  |
| learner.licence_case | dl_eligible_on | date | Yes |  |  |  |
| learner.licence_case | ll_expires_on | date | Yes |  |  |  |
| learner.licence_case | mock_ready | boolean | No |  |  |  |
| learner.licence_case | mock_last_score | integer | Yes |  |  |  |
| learner.licence_case | dl_test_at | timestamp with time zone | Yes |  |  |  |
| learner.licence_case | dl_attempts | integer | No |  |  |  |
| learner.licence_case | passed_first_try | boolean | Yes |  |  |  |
| learner.licence_case | test_vehicle_id | uuid | Yes |  |  |  |
| learner.licence_case | test_vehicle_code | text | Yes |  |  |  |
| learner.licence_case | dl_number | text | Yes |  |  |  |
| learner.licence_case | dl_issued_on | date | Yes |  |  |  |
| learner.licence_case | created_at | timestamp with time zone | No |  |  |  |
| learner.licence_case | updated_at | timestamp with time zone | No |  |  |  |
| learner.licence_case | created_by_email | text | Yes |  |  |  |
| learner.licence_case | version | bigint | No |  |  |  |
| learner.licence_stage_log | id | uuid | No | PK | Yes |  |
| learner.licence_stage_log | licence_case_id | uuid | No |  |  | FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id) |
| learner.licence_stage_log | learner_id | uuid | No |  |  |  |
| learner.licence_stage_log | from_stage | text | Yes |  |  |  |
| learner.licence_stage_log | to_stage | text | No |  |  |  |
| learner.licence_stage_log | note | text | Yes |  |  |  |
| learner.licence_stage_log | changed_by_email | text | Yes |  |  |  |
| learner.licence_stage_log | created_at | timestamp with time zone | No |  |  |  |
| learner.licence_stage_log | updated_at | timestamp with time zone | No |  |  |  |
| learner.licence_stage_log | created_by_email | text | Yes |  |  |  |
| learner.licence_stage_log | version | bigint | No |  |  |  |
| learner.review | id | uuid | No | PK | Yes |  |
| learner.review | learner_id | uuid | No |  |  |  |
| learner.review | learner_name | text | Yes |  |  |  |
| learner.review | course_name | text | Yes |  |  |  |
| learner.review | requested_at | timestamp with time zone | No |  |  |  |
| learner.review | rating | integer | Yes |  |  |  |
| learner.review | comment | text | Yes |  |  |  |
| learner.review | submitted_at | timestamp with time zone | Yes |  |  |  |
| learner.review | offered_course_code | text | Yes |  |  |  |
| learner.review | offered_course_name | text | Yes |  |  |  |
| learner.review | offer_status | text | No |  |  |  |
| learner.review | created_at | timestamp with time zone | No |  |  |  |
| learner.review | updated_at | timestamp with time zone | No |  |  |  |
| learner.review | created_by_email | text | Yes |  |  |  |
| learner.review | version | bigint | No |  |  |  |
| learner.review | follow_up_enquiry_id | uuid | Yes |  |  |  |
| learner.rto_test | id | uuid | No | PK | Yes |  |
| learner.rto_test | licence_case_id | uuid | No |  |  | FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id) |
| learner.rto_test | learner_id | uuid | No |  |  |  |
| learner.rto_test | learner_name | text | Yes |  |  |  |
| learner.rto_test | learner_phone | text | Yes |  |  |  |
| learner.rto_test | test_type | text | No |  |  |  |
| learner.rto_test | attempt_no | integer | No |  |  |  |
| learner.rto_test | rto_office | text | Yes |  |  |  |
| learner.rto_test | booking_ref | text | Yes |  |  |  |
| learner.rto_test | slot_at | timestamp with time zone | No |  |  |  |
| learner.rto_test | status | text | No |  |  |  |
| learner.rto_test | vehicle_id | uuid | Yes |  |  |  |
| learner.rto_test | vehicle_code | text | Yes |  |  |  |
| learner.rto_test | test_lesson_id | uuid | Yes |  |  |  |
| learner.rto_test | result_note | text | Yes |  |  |  |
| learner.rto_test | result_by_email | text | Yes |  |  |  |
| learner.rto_test | result_at | timestamp with time zone | Yes |  |  |  |
| learner.rto_test | created_at | timestamp with time zone | No |  |  |  |
| learner.rto_test | updated_at | timestamp with time zone | No |  |  |  |
| learner.rto_test | created_by_email | text | Yes |  |  |  |
| learner.rto_test | version | bigint | No |  |  |  |
| learner.rto_test | suggested_retest_on | date | Yes |  |  |  |
| learner.scheduling_request | id | uuid | No | PK | Yes |  |
| learner.scheduling_request | learner_id | uuid | No |  |  | FOREIGN KEY (learner_id) REFERENCES learner.learner(id) |
| learner.scheduling_request | channel | text | No |  |  |  |
| learner.scheduling_request | request_text | character varying(500) | No |  |  |  |
| learner.scheduling_request | recorded_by | text | No |  |  |  |
| learner.scheduling_request | recorded_at | timestamp with time zone | No |  |  |  |
| training.bookable_vehicle | id | uuid | No | PK | Yes |  |
| training.bookable_vehicle | created_at | timestamp with time zone | No |  |  |  |
| training.bookable_vehicle | updated_at | timestamp with time zone | No |  |  |  |
| training.bookable_vehicle | created_by_email | text | Yes |  |  |  |
| training.bookable_vehicle | version | bigint | No |  |  |  |
| training.bookable_vehicle | vehicle_id | uuid | No |  | Yes |  |
| training.bookable_vehicle | code | text | No |  |  |  |
| training.bookable_vehicle | registration_no | text | No |  |  |  |
| training.bookable_vehicle | vehicle_type | text | No |  |  |  |
| training.bookable_vehicle | make | text | Yes |  |  |  |
| training.bookable_vehicle | model | text | Yes |  |  |  |
| training.bookable_vehicle | transmission | text | Yes |  |  |  |
| training.bookable_vehicle | dual_control | boolean | No |  |  |  |
| training.bookable_vehicle | status | text | No |  |  |  |
| training.bookable_vehicle | bookable | boolean | No |  |  |  |
| training.bookable_vehicle | saved_at | timestamp with time zone | No |  |  |  |
| training.calendar_hold | id | uuid | No | PK | Yes |  |
| training.calendar_hold | created_at | timestamp with time zone | No |  |  |  |
| training.calendar_hold | updated_at | timestamp with time zone | No |  |  |  |
| training.calendar_hold | created_by_email | text | Yes |  |  |  |
| training.calendar_hold | version | bigint | No |  |  |  |
| training.calendar_hold | person_type | text | No |  |  |  |
| training.calendar_hold | person_id | uuid | No |  |  |  |
| training.calendar_hold | from_at | timestamp with time zone | No |  |  |  |
| training.calendar_hold | to_at | timestamp with time zone | No |  |  |  |
| training.calendar_hold | source_ref | text | No |  |  |  |
| training.calendar_hold | reason | text | Yes |  |  |  |
| training.call_log | id | uuid | No | PK | Yes |  |
| training.call_log | created_at | timestamp with time zone | No |  |  |  |
| training.call_log | updated_at | timestamp with time zone | No |  |  |  |
| training.call_log | created_by_email | text | Yes |  |  |  |
| training.call_log | version | bigint | No |  |  |  |
| training.call_log | call_task_id | uuid | No |  |  | FOREIGN KEY (call_task_id) REFERENCES training.call_task(id) |
| training.call_log | lesson_id | uuid | No |  |  |  |
| training.call_log | lesson_no | text | No |  |  |  |
| training.call_log | contact_name | text | No |  |  |  |
| training.call_log | phone_called | text | No |  |  |  |
| training.call_log | attempt_no | integer | No |  |  |  |
| training.call_log | called_by_email | text | No |  |  |  |
| training.call_log | called_at | timestamp with time zone | No |  |  |  |
| training.call_log | spoke_to | text | No |  |  |  |
| training.call_log | outcome | text | No |  |  |  |
| training.call_log | note | text | Yes |  |  |  |
| training.call_log | callback_at | timestamp with time zone | Yes |  |  |  |
| training.call_log | old_from_at | timestamp with time zone | Yes |  |  |  |
| training.call_log | new_from_at | timestamp with time zone | Yes |  |  |  |
| training.call_log | counted_as_used | boolean | No |  |  |  |
| training.call_log | request_key | text | No |  | Yes |  |
| training.call_task | id | uuid | No | PK | Yes |  |
| training.call_task | created_at | timestamp with time zone | No |  |  |  |
| training.call_task | updated_at | timestamp with time zone | No |  |  |  |
| training.call_task | created_by_email | text | Yes |  |  |  |
| training.call_task | version | bigint | No |  |  |  |
| training.call_task | lesson_id | uuid | No |  |  | FOREIGN KEY (lesson_id) REFERENCES training.lesson(id) |
| training.call_task | lesson_no | text | No |  |  |  |
| training.call_task | lesson_kind | text | No |  |  |  |
| training.call_task | lesson_on | date | No |  |  |  |
| training.call_task | lesson_from_at | timestamp with time zone | No |  |  |  |
| training.call_task | learner_id | uuid | Yes |  |  |  |
| training.call_task | enquiry_id | uuid | Yes |  |  |  |
| training.call_task | contact_name | text | No |  |  |  |
| training.call_task | contact_phone | text | No |  |  |  |
| training.call_task | other_contact_name | text | Yes |  |  |  |
| training.call_task | other_contact_phone | text | Yes |  |  |  |
| training.call_task | instructor_name | text | Yes |  |  |  |
| training.call_task | vehicle_code | text | Yes |  |  |  |
| training.call_task | pickup_address | text | Yes |  |  |  |
| training.call_task | task_type | text | No |  |  |  |
| training.call_task | reason_text | text | Yes |  |  |  |
| training.call_task | priority | integer | No |  |  |  |
| training.call_task | status | text | No |  |  |  |
| training.call_task | due_at | timestamp with time zone | No |  |  |  |
| training.call_task | next_call_at | timestamp with time zone | Yes |  |  |  |
| training.call_task | attempts | integer | No |  |  |  |
| training.call_task | wrong_number | boolean | No |  |  |  |
| training.call_task | claimed_by_email | text | Yes |  |  |  |
| training.call_task | claimed_until | timestamp with time zone | Yes |  |  |  |
| training.call_task | last_called_at | timestamp with time zone | Yes |  |  |  |
| training.call_task | last_called_by_email | text | Yes |  |  |  |
| training.call_task | last_outcome | text | Yes |  |  |  |
| training.call_task | last_note | text | Yes |  |  |  |
| training.call_task | closed_at | timestamp with time zone | Yes |  |  |  |
| training.call_task | closed_by_email | text | Yes |  |  |  |
| training.call_task | closed_reason | text | Yes |  |  |  |
| training.class_booking | id | uuid | No | PK | Yes |  |
| training.class_booking | created_at | timestamp with time zone | No |  |  |  |
| training.class_booking | updated_at | timestamp with time zone | No |  |  |  |
| training.class_booking | created_by_email | text | Yes |  |  |  |
| training.class_booking | version | bigint | No |  |  |  |
| training.class_booking | session_id | uuid | No |  |  | FOREIGN KEY (session_id) REFERENCES training.class_session(id) ON DELETE CASCADE |
| training.class_booking | session_type | text | No |  |  |  |
| training.class_booking | title | text | No |  |  |  |
| training.class_booking | room | text | No |  |  |  |
| training.class_booking | starts_at | timestamp with time zone | No |  |  |  |
| training.class_booking | ends_at | timestamp with time zone | No |  |  |  |
| training.class_booking | package_id | uuid | No |  |  |  |
| training.class_booking | learner_id | uuid | No |  |  |  |
| training.class_booking | learner_name | text | No |  |  |  |
| training.class_booking | learner_phone | text | Yes |  |  |  |
| training.class_booking | learner_email | text | Yes |  |  |  |
| training.class_booking | status | text | No |  |  |  |
| training.class_booking | booked_via | text | No |  |  |  |
| training.class_booking | marked_by_email | text | Yes |  |  |  |
| training.class_booking | marked_at | timestamp with time zone | Yes |  |  |  |
| training.class_session | id | uuid | No | PK | Yes |  |
| training.class_session | created_at | timestamp with time zone | No |  |  |  |
| training.class_session | updated_at | timestamp with time zone | No |  |  |  |
| training.class_session | created_by_email | text | Yes |  |  |  |
| training.class_session | version | bigint | No |  |  |  |
| training.class_session | session_type | text | No |  |  |  |
| training.class_session | title | text | No |  |  |  |
| training.class_session | room | text | No |  |  |  |
| training.class_session | vehicle_type | text | Yes |  |  |  |
| training.class_session | starts_at | timestamp with time zone | No |  |  |  |
| training.class_session | ends_at | timestamp with time zone | No |  |  |  |
| training.class_session | teacher_instructor_id | uuid | Yes |  |  |  |
| training.class_session | teacher_name | text | No |  |  |  |
| training.class_session | capacity | integer | No |  |  |  |
| training.class_session | booked_count | integer | No |  |  |  |
| training.class_session | status | text | No |  |  |  |
| training.class_session | cancel_reason | text | Yes |  |  |  |
| training.instructor | id | uuid | No | PK | Yes |  |
| training.instructor | created_at | timestamp with time zone | No |  |  |  |
| training.instructor | updated_at | timestamp with time zone | No |  |  |  |
| training.instructor | created_by_email | text | Yes |  |  |  |
| training.instructor | version | bigint | No |  |  |  |
| training.instructor | code | text | No |  | Yes |  |
| training.instructor | full_name | text | No |  |  |  |
| training.instructor | phone | text | No |  |  |  |
| training.instructor | email | text | No |  | Yes |  |
| training.instructor | gender | text | No |  |  |  |
| training.instructor | can_teach_car | boolean | No |  |  |  |
| training.instructor | can_teach_scooter | boolean | No |  |  |  |
| training.instructor | max_minutes_per_day | integer | No |  |  |  |
| training.instructor | has_rate | boolean | No |  |  |  |
| training.instructor | joined_on | date | Yes |  |  |  |
| training.instructor | active | boolean | No |  |  |  |
| training.instructor_leave | id | uuid | No | PK | Yes |  |
| training.instructor_leave | created_at | timestamp with time zone | No |  |  |  |
| training.instructor_leave | updated_at | timestamp with time zone | No |  |  |  |
| training.instructor_leave | created_by_email | text | Yes |  |  |  |
| training.instructor_leave | version | bigint | No |  |  |  |
| training.instructor_leave | instructor_id | uuid | No |  |  | FOREIGN KEY (instructor_id) REFERENCES training.instructor(id) |
| training.instructor_leave | instructor_name | text | No |  |  |  |
| training.instructor_leave | leave_type | text | No |  |  |  |
| training.instructor_leave | from_at | timestamp with time zone | No |  |  |  |
| training.instructor_leave | to_at | timestamp with time zone | No |  |  |  |
| training.instructor_leave | note | text | Yes |  |  |  |
| training.instructor_leave | lessons_affected | integer | No |  |  |  |
| training.instructor_leave | lessons_moved | integer | No |  |  |  |
| training.instructor_leave | lessons_pending | integer | No |  |  |  |
| training.instructor_leave | cancelled_at | timestamp with time zone | Yes |  |  |  |
| training.instructor_leave | cancelled_by_email | text | Yes |  |  |  |
| training.instructor_rate | id | uuid | No | PK | Yes |  |
| training.instructor_rate | created_at | timestamp with time zone | No |  |  |  |
| training.instructor_rate | updated_at | timestamp with time zone | No |  |  |  |
| training.instructor_rate | created_by_email | text | Yes |  |  |  |
| training.instructor_rate | version | bigint | No |  |  |  |
| training.instructor_rate | instructor_id | uuid | No |  |  | FOREIGN KEY (instructor_id) REFERENCES training.instructor(id) |
| training.instructor_rate | instructor_name | text | No |  |  |  |
| training.instructor_rate | hourly_rate | numeric(12,2) | No |  |  |  |
| training.instructor_rate | from_date | date | No |  |  |  |
| training.instructor_shift | id | uuid | No | PK | Yes |  |
| training.instructor_shift | created_at | timestamp with time zone | No |  |  |  |
| training.instructor_shift | updated_at | timestamp with time zone | No |  |  |  |
| training.instructor_shift | created_by_email | text | Yes |  |  |  |
| training.instructor_shift | version | bigint | No |  |  |  |
| training.instructor_shift | instructor_id | uuid | No |  |  | FOREIGN KEY (instructor_id) REFERENCES training.instructor(id) |
| training.instructor_shift | day_of_week | integer | No |  |  |  |
| training.instructor_shift | shift_name | text | No |  |  |  |
| training.instructor_shift | from_time | time without time zone | No |  |  |  |
| training.instructor_shift | to_time | time without time zone | No |  |  |  |
| training.instructor_shift | valid_from | date | No |  |  |  |
| training.instructor_shift | valid_to | date | Yes |  |  |  |
| training.learner_skill | id | uuid | No | PK | Yes |  |
| training.learner_skill | created_at | timestamp with time zone | No |  |  |  |
| training.learner_skill | updated_at | timestamp with time zone | No |  |  |  |
| training.learner_skill | created_by_email | text | Yes |  |  |  |
| training.learner_skill | version | bigint | No |  |  |  |
| training.learner_skill | learner_id | uuid | No |  |  |  |
| training.learner_skill | vehicle_type | text | No |  |  |  |
| training.learner_skill | skill_code | text | No |  |  |  |
| training.learner_skill | skill_name | text | No |  |  |  |
| training.learner_skill | sort_order | integer | No |  |  |  |
| training.learner_skill | latest_rating | integer | No |  |  |  |
| training.learner_skill | previous_rating | integer | Yes |  |  |  |
| training.learner_skill | times_practised | integer | No |  |  |  |
| training.learner_skill | last_practised_on | date | No |  |  |  |
| training.learner_skill | last_instructor_name | text | Yes |  |  |  |
| training.lesson | id | uuid | No | PK | Yes |  |
| training.lesson | created_at | timestamp with time zone | No |  |  |  |
| training.lesson | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson | created_by_email | text | Yes |  |  |  |
| training.lesson | version | bigint | No |  |  |  |
| training.lesson | lesson_no | text | No |  | Yes |  |
| training.lesson | kind | text | No |  |  |  |
| training.lesson | status | text | No |  |  |  |
| training.lesson | package_id | uuid | Yes |  |  | FOREIGN KEY (package_id) REFERENCES training.lesson_package(id) |
| training.lesson | enrolment_id | uuid | Yes |  |  |  |
| training.lesson | enquiry_id | uuid | Yes |  |  |  |
| training.lesson | rto_test_id | uuid | Yes |  |  |  |
| training.lesson | learner_id | uuid | Yes |  |  |  |
| training.lesson | learner_name | text | No |  |  |  |
| training.lesson | learner_phone | text | Yes |  |  |  |
| training.lesson | learner_email | text | Yes |  |  |  |
| training.lesson | course_code | text | Yes |  |  |  |
| training.lesson | course_name | text | Yes |  |  |  |
| training.lesson | vehicle_type | text | No |  |  |  |
| training.lesson | instructor_id | uuid | Yes |  |  | FOREIGN KEY (instructor_id) REFERENCES training.instructor(id) |
| training.lesson | instructor_name | text | Yes |  |  |  |
| training.lesson | instructor_phone | text | Yes |  |  |  |
| training.lesson | instructor_email | text | Yes |  |  |  |
| training.lesson | vehicle_id | uuid | Yes |  |  |  |
| training.lesson | vehicle_code | text | Yes |  |  |  |
| training.lesson | registration_no | text | Yes |  |  |  |
| training.lesson | lesson_on | date | No |  |  |  |
| training.lesson | from_at | timestamp with time zone | No |  |  |  |
| training.lesson | to_at | timestamp with time zone | No |  |  |  |
| training.lesson | busy_from_at | timestamp with time zone | No |  |  |  |
| training.lesson | busy_to_at | timestamp with time zone | No |  |  |  |
| training.lesson | lesson_minutes | integer | No |  |  |  |
| training.lesson | pickup_required | boolean | No |  |  |  |
| training.lesson | pickup_address | text | Yes |  |  |  |
| training.lesson | pickup_area | text | Yes |  |  |  |
| training.lesson | pickup_lat | numeric(9,6) | Yes |  |  |  |
| training.lesson | pickup_lng | numeric(9,6) | Yes |  |  |  |
| training.lesson | booked_via | text | No |  |  |  |
| training.lesson | charge_amount | numeric(12,2) | Yes |  |  |  |
| training.lesson | confirmation_status | text | No |  |  |  |
| training.lesson | confirmed_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | confirmed_via | text | Yes |  |  |  |
| training.lesson | confirmed_by_email | text | Yes |  |  |  |
| training.lesson | call_attempts | integer | No |  |  |  |
| training.lesson | last_call_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | last_call_outcome | text | Yes |  |  |  |
| training.lesson | started_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | ended_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | taught_minutes | integer | Yes |  |  |  |
| training.lesson | start_km | integer | Yes |  |  |  |
| training.lesson | end_km | integer | Yes |  |  |  |
| training.lesson | hourly_rate | numeric(12,2) | Yes |  |  |  |
| training.lesson | package_lesson_no | integer | Yes |  |  |  |
| training.lesson | trial_feedback | text | Yes |  |  |  |
| training.lesson | attention_reason | text | Yes |  |  |  |
| training.lesson | attention_ref | text | Yes |  |  |  |
| training.lesson | reassign_tries | integer | No |  |  |  |
| training.lesson | cancelled_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | cancelled_by | text | Yes |  |  |  |
| training.lesson | cancel_reason | text | Yes |  |  |  |
| training.lesson | late_waived | boolean | No |  |  |  |
| training.lesson | waive_reason | text | Yes |  |  |  |
| training.lesson | moved_from_lesson_id | uuid | Yes |  |  |  |
| training.lesson | closed_at | timestamp with time zone | Yes |  |  |  |
| training.lesson | closed_by_email | text | Yes |  |  |  |
| training.lesson_change_log | id | uuid | No | PK | Yes |  |
| training.lesson_change_log | created_at | timestamp with time zone | No |  |  |  |
| training.lesson_change_log | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson_change_log | created_by_email | text | Yes |  |  |  |
| training.lesson_change_log | version | bigint | No |  |  |  |
| training.lesson_change_log | lesson_id | uuid | No |  |  | FOREIGN KEY (lesson_id) REFERENCES training.lesson(id) |
| training.lesson_change_log | lesson_no | text | No |  |  |  |
| training.lesson_change_log | action | text | No |  |  |  |
| training.lesson_change_log | old_value | text | Yes |  |  |  |
| training.lesson_change_log | new_value | text | Yes |  |  |  |
| training.lesson_change_log | reason | text | Yes |  |  |  |
| training.lesson_change_log | source_ref | text | Yes |  |  |  |
| training.lesson_change_log | done_by_email | text | Yes |  |  |  |
| training.lesson_change_log | done_at | timestamp with time zone | No |  |  |  |
| training.lesson_feedback | id | uuid | No | PK | Yes |  |
| training.lesson_feedback | created_at | timestamp with time zone | No |  |  |  |
| training.lesson_feedback | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson_feedback | created_by_email | text | Yes |  |  |  |
| training.lesson_feedback | version | bigint | No |  |  |  |
| training.lesson_feedback | lesson_id | uuid | No |  | Yes |  |
| training.lesson_feedback | lesson_no | text | No |  |  |  |
| training.lesson_feedback | lesson_on | date | No |  |  |  |
| training.lesson_feedback | learner_id | uuid | No |  |  |  |
| training.lesson_feedback | learner_name | text | No |  |  |  |
| training.lesson_feedback | instructor_id | uuid | No |  |  |  |
| training.lesson_feedback | instructor_name | text | No |  |  |  |
| training.lesson_feedback | rating | integer | No |  |  |  |
| training.lesson_feedback | comment | text | Yes |  |  |  |
| training.lesson_feedback | handled_by_email | text | Yes |  |  |  |
| training.lesson_feedback | handled_note | text | Yes |  |  |  |
| training.lesson_feedback | handled_at | timestamp with time zone | Yes |  |  |  |
| training.lesson_note | id | uuid | No | PK | Yes |  |
| training.lesson_note | created_at | timestamp with time zone | No |  |  |  |
| training.lesson_note | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson_note | created_by_email | text | Yes |  |  |  |
| training.lesson_note | version | bigint | No |  |  |  |
| training.lesson_note | lesson_id | uuid | No |  | Yes |  |
| training.lesson_note | lesson_no | text | No |  |  |  |
| training.lesson_note | lesson_on | date | No |  |  |  |
| training.lesson_note | package_lesson_no | integer | Yes |  |  |  |
| training.lesson_note | learner_id | uuid | No |  |  |  |
| training.lesson_note | learner_name | text | No |  |  |  |
| training.lesson_note | vehicle_type | text | No |  |  |  |
| training.lesson_note | instructor_id | uuid | No |  |  |  |
| training.lesson_note | instructor_name | text | No |  |  |  |
| training.lesson_note | instructor_email | text | Yes |  |  |  |
| training.lesson_note | status | text | No |  |  |  |
| training.lesson_note | practised | text | Yes |  |  |  |
| training.lesson_note | overall_rating | integer | Yes |  |  |  |
| training.lesson_note | next_focus | text | Yes |  |  |  |
| training.lesson_note | staff_note | text | Yes |  |  |  |
| training.lesson_note | written_at | timestamp with time zone | Yes |  |  |  |
| training.lesson_note | written_by_email | text | Yes |  |  |  |
| training.lesson_note | lesson_closed_at | timestamp with time zone | No |  |  |  |
| training.lesson_package | id | uuid | No | PK | Yes |  |
| training.lesson_package | created_at | timestamp with time zone | No |  |  |  |
| training.lesson_package | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson_package | created_by_email | text | Yes |  |  |  |
| training.lesson_package | version | bigint | No |  |  |  |
| training.lesson_package | enrolment_id | uuid | No |  | Yes |  |
| training.lesson_package | enrolment_no | text | Yes |  |  |  |
| training.lesson_package | learner_id | uuid | No |  |  |  |
| training.lesson_package | learner_name | text | No |  |  |  |
| training.lesson_package | learner_phone | text | No |  |  |  |
| training.lesson_package | learner_email | text | Yes |  |  |  |
| training.lesson_package | parent_name | text | Yes |  |  |  |
| training.lesson_package | parent_phone | text | Yes |  |  |  |
| training.lesson_package | parent_email | text | Yes |  |  |  |
| training.lesson_package | parent_can_view | boolean | No |  |  |  |
| training.lesson_package | course_code | text | No |  |  |  |
| training.lesson_package | course_name | text | No |  |  |  |
| training.lesson_package | vehicle_type | text | No |  |  |  |
| training.lesson_package | lesson_minutes | integer | No |  |  |  |
| training.lesson_package | lessons_total | integer | No |  |  |  |
| training.lesson_package | lessons_used | integer | No |  |  |  |
| training.lesson_package | lessons_booked | integer | No |  |  |  |
| training.lesson_package | late_cancel_count | integer | No |  |  |  |
| training.lesson_package | no_show_count | integer | No |  |  |  |
| training.lesson_package | simulator_sessions | integer | No |  |  |  |
| training.lesson_package | includes_theory | boolean | No |  |  |  |
| training.lesson_package | includes_road_signs | boolean | No |  |  |  |
| training.lesson_package | includes_test_car | boolean | No |  |  |  |
| training.lesson_package | extra_lesson_price | numeric(12,2) | Yes |  |  |  |
| training.lesson_package | pickup_required | boolean | No |  |  |  |
| training.lesson_package | pickup_address | text | Yes |  |  |  |
| training.lesson_package | pickup_area | text | Yes |  |  |  |
| training.lesson_package | pickup_lat | numeric(9,6) | Yes |  |  |  |
| training.lesson_package | pickup_lng | numeric(9,6) | Yes |  |  |  |
| training.lesson_package | wants_woman_instructor | boolean | No |  |  |  |
| training.lesson_package | preferred_days | text[] | Yes |  |  |  |
| training.lesson_package | preferred_time_from | time without time zone | Yes |  |  |  |
| training.lesson_package | preferred_time_to | time without time zone | Yes |  |  |  |
| training.lesson_package | has_learner_licence | boolean | No |  |  |  |
| training.lesson_package | ll_number | text | Yes |  |  |  |
| training.lesson_package | ll_expires_on | date | Yes |  |  |  |
| training.lesson_package | has_driving_licence | boolean | No |  |  |  |
| training.lesson_package | usual_instructor_id | uuid | Yes |  |  |  |
| training.lesson_package | usual_instructor_name | text | Yes |  |  |  |
| training.lesson_package | usual_vehicle_id | uuid | Yes |  |  |  |
| training.lesson_package | usual_vehicle_code | text | Yes |  |  |  |
| training.lesson_package | last_lesson_on | date | Yes |  |  |  |
| training.lesson_package | status | text | No |  |  |  |
| training.lesson_package | activated_at | timestamp with time zone | No |  |  |  |
| training.lesson_skill | id | uuid | No | PK | Yes |  |
| training.lesson_skill | created_at | timestamp with time zone | No |  |  |  |
| training.lesson_skill | updated_at | timestamp with time zone | No |  |  |  |
| training.lesson_skill | created_by_email | text | Yes |  |  |  |
| training.lesson_skill | version | bigint | No |  |  |  |
| training.lesson_skill | lesson_note_id | uuid | No |  |  | FOREIGN KEY (lesson_note_id) REFERENCES training.lesson_note(id) ON DELETE CASCADE |
| training.lesson_skill | lesson_id | uuid | No |  |  |  |
| training.lesson_skill | lesson_on | date | No |  |  |  |
| training.lesson_skill | learner_id | uuid | No |  |  |  |
| training.lesson_skill | vehicle_type | text | No |  |  |  |
| training.lesson_skill | skill_code | text | No |  |  |  |
| training.lesson_skill | skill_name | text | No |  |  |  |
| training.lesson_skill | rating | integer | No |  |  |  |
| training.mock_answer | id | uuid | No | PK | Yes |  |
| training.mock_answer | created_at | timestamp with time zone | No |  |  |  |
| training.mock_answer | updated_at | timestamp with time zone | No |  |  |  |
| training.mock_answer | created_by_email | text | Yes |  |  |  |
| training.mock_answer | version | bigint | No |  |  |  |
| training.mock_answer | mock_test_id | uuid | No |  |  | FOREIGN KEY (mock_test_id) REFERENCES training.mock_test(id) ON DELETE CASCADE |
| training.mock_answer | question_no | integer | No |  |  |  |
| training.mock_answer | question_id | uuid | No |  |  |  |
| training.mock_answer | question_text | text | No |  |  |  |
| training.mock_answer | picture_path | text | Yes |  |  |  |
| training.mock_answer | option_1 | text | No |  |  |  |
| training.mock_answer | option_2 | text | No |  |  |  |
| training.mock_answer | option_3 | text | Yes |  |  |  |
| training.mock_answer | option_4 | text | Yes |  |  |  |
| training.mock_answer | correct_option | integer | No |  |  |  |
| training.mock_answer | explanation | text | Yes |  |  |  |
| training.mock_answer | chosen_option | integer | Yes |  |  |  |
| training.mock_answer | is_correct | boolean | Yes |  |  |  |
| training.mock_test | id | uuid | No | PK | Yes |  |
| training.mock_test | created_at | timestamp with time zone | No |  |  |  |
| training.mock_test | updated_at | timestamp with time zone | No |  |  |  |
| training.mock_test | created_by_email | text | Yes |  |  |  |
| training.mock_test | version | bigint | No |  |  |  |
| training.mock_test | learner_id | uuid | No |  |  |  |
| training.mock_test | learner_name | text | No |  |  |  |
| training.mock_test | vehicle_type | text | No |  |  |  |
| training.mock_test | status | text | No |  |  |  |
| training.mock_test | started_at | timestamp with time zone | No |  |  |  |
| training.mock_test | expires_at | timestamp with time zone | No |  |  |  |
| training.mock_test | submitted_at | timestamp with time zone | Yes |  |  |  |
| training.mock_test | question_count | integer | No |  |  |  |
| training.mock_test | correct_count | integer | Yes |  |  |  |
| training.mock_test | score_percent | integer | Yes |  |  |  |
| training.mock_test | pass_percent | integer | No |  |  |  |
| training.mock_test | passed | boolean | Yes |  |  |  |
| training.progress_package_copy | id | uuid | No | PK | Yes |  |
| training.progress_package_copy | created_at | timestamp with time zone | No |  |  |  |
| training.progress_package_copy | updated_at | timestamp with time zone | No |  |  |  |
| training.progress_package_copy | created_by_email | text | Yes |  |  |  |
| training.progress_package_copy | version | bigint | No |  |  |  |
| training.progress_package_copy | enrolment_id | uuid | No |  | Yes |  |
| training.progress_package_copy | learner_id | uuid | No |  |  |  |
| training.progress_package_copy | learner_name | text | No |  |  |  |
| training.progress_package_copy | learner_phone | text | Yes |  |  |  |
| training.progress_package_copy | learner_email | text | Yes |  |  |  |
| training.progress_package_copy | parent_email | text | Yes |  |  |  |
| training.progress_package_copy | parent_can_view | boolean | No |  |  |  |
| training.progress_package_copy | course_code | text | Yes |  |  |  |
| training.progress_package_copy | vehicle_type | text | No |  |  |  |
| training.progress_package_copy | includes_theory | boolean | No |  |  |  |
| training.progress_package_copy | includes_road_signs | boolean | No |  |  |  |
| training.progress_package_copy | simulator_sessions | integer | No |  |  |  |
| training.progress_package_copy | status | text | No |  |  |  |
| training.progress_package_copy | activated_at | timestamp with time zone | No |  |  |  |
| training.question | id | uuid | No | PK | Yes |  |
| training.question | created_at | timestamp with time zone | No |  |  |  |
| training.question | updated_at | timestamp with time zone | No |  |  |  |
| training.question | created_by_email | text | Yes |  |  |  |
| training.question | version | bigint | No |  |  |  |
| training.question | code | text | No |  | Yes |  |
| training.question | vehicle_type | text | No |  |  |  |
| training.question | topic | text | No |  |  |  |
| training.question | question_text | text | No |  |  |  |
| training.question | picture_path | text | Yes |  |  |  |
| training.question | option_1 | text | No |  |  |  |
| training.question | option_2 | text | No |  |  |  |
| training.question | option_3 | text | Yes |  |  |  |
| training.question | option_4 | text | Yes |  |  |  |
| training.question | correct_option | integer | No |  |  |  |
| training.question | explanation | text | Yes |  |  |  |
| training.question | active | boolean | No |  |  |  |
| training.readiness | id | uuid | No | PK | Yes |  |
| training.readiness | created_at | timestamp with time zone | No |  |  |  |
| training.readiness | updated_at | timestamp with time zone | No |  |  |  |
| training.readiness | created_by_email | text | Yes |  |  |  |
| training.readiness | version | bigint | No |  |  |  |
| training.readiness | learner_id | uuid | No |  |  |  |
| training.readiness | learner_name | text | No |  |  |  |
| training.readiness | learner_phone | text | Yes |  |  |  |
| training.readiness | vehicle_type | text | No |  |  |  |
| training.readiness | mock_ready | boolean | No |  |  |  |
| training.readiness | last_score_percent | integer | Yes |  |  |  |
| training.readiness | good_in_a_row | integer | No |  |  |  |
| training.readiness | tests_taken | integer | No |  |  |  |
| training.readiness | last_test_at | timestamp with time zone | Yes |  |  |  |
| training.skill | id | uuid | No | PK | Yes |  |
| training.skill | created_at | timestamp with time zone | No |  |  |  |
| training.skill | updated_at | timestamp with time zone | No |  |  |  |
| training.skill | created_by_email | text | Yes |  |  |  |
| training.skill | version | bigint | No |  |  |  |
| training.skill | code | text | No |  |  |  |
| training.skill | name | text | No |  |  |  |
| training.skill | vehicle_type | text | No |  |  |  |
| training.skill | sort_order | integer | No |  |  |  |
| training.skill | active | boolean | No |  |  |  |
| training.vehicle_block | id | uuid | No | PK | Yes |  |
| training.vehicle_block | created_at | timestamp with time zone | No |  |  |  |
| training.vehicle_block | updated_at | timestamp with time zone | No |  |  |  |
| training.vehicle_block | created_by_email | text | Yes |  |  |  |
| training.vehicle_block | version | bigint | No |  |  |  |
| training.vehicle_block | vehicle_id | uuid | No |  |  |  |
| training.vehicle_block | vehicle_code | text | Yes |  |  |  |
| training.vehicle_block | source_ref | text | No |  |  |  |
| training.vehicle_block | reason | text | Yes |  |  |  |
| training.vehicle_block | from_at | timestamp with time zone | No |  |  |  |
| training.vehicle_block | until_at | timestamp with time zone | Yes |  |  |  |
| training.vehicle_block | removed_at | timestamp with time zone | Yes |  |  |  |
| public.email_tokens | id | uuid | No | PK | Yes |  |
| public.email_tokens | user_id | uuid | No |  |  | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE |
| public.email_tokens | token_hash | character varying(64) | No |  | Yes |  |
| public.email_tokens | type | character varying(20) | No |  |  |  |
| public.email_tokens | expires_at | timestamp with time zone | No |  |  |  |
| public.email_tokens | used_at | timestamp with time zone | Yes |  |  |  |
| public.email_tokens | created_at | timestamp with time zone | No |  |  |  |
| public.oauth_accounts | id | uuid | No | PK | Yes |  |
| public.oauth_accounts | user_id | uuid | No |  |  | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE |
| public.oauth_accounts | provider | character varying(30) | No |  |  |  |
| public.oauth_accounts | provider_user_id | character varying(255) | No |  |  |  |
| public.oauth_accounts | created_at | timestamp with time zone | No |  |  |  |
| public.refresh_tokens | id | uuid | No | PK | Yes |  |
| public.refresh_tokens | user_id | uuid | No |  |  | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE |
| public.refresh_tokens | token_hash | character varying(64) | No |  | Yes |  |
| public.refresh_tokens | expires_at | timestamp with time zone | No |  |  |  |
| public.refresh_tokens | revoked | boolean | No |  |  |  |
| public.refresh_tokens | created_at | timestamp with time zone | No |  |  |  |
| public.roles | id | smallint | No | PK | Yes |  |
| public.roles | name | character varying(50) | No |  | Yes |  |
| public.user_roles | user_id | uuid | No | PK |  | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE |
| public.user_roles | role_id | smallint | No | PK |  | FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE |
| public.users | id | uuid | No | PK | Yes |  |
| public.users | email | character varying(255) | No |  | Yes |  |
| public.users | password_hash | character varying(100) | Yes |  |  |  |
| public.users | full_name | character varying(150) | Yes |  |  |  |
| public.users | email_verified | boolean | No |  |  |  |
| public.users | enabled | boolean | No |  |  |  |
| public.users | created_at | timestamp with time zone | No |  |  |  |
| public.users | updated_at | timestamp with time zone | No |  |  |  |

## Unique indexes

| Table | Definition including conditional uniqueness |
|---|---|
| common.notification | CREATE UNIQUE INDEX notification_pkey ON common.notification USING btree (id) |
| common.notification | CREATE UNIQUE INDEX uq_notification_dedupe_key ON common.notification USING btree (dedupe_key) |
| common.setting | CREATE UNIQUE INDEX setting_pkey ON common.setting USING btree (id) |
| common.setting | CREATE UNIQUE INDEX uq_setting_key ON common.setting USING btree (setting_key) |
| common.stored_file | CREATE UNIQUE INDEX stored_file_pkey ON common.stored_file USING btree (id) |
| common.stored_file | CREATE UNIQUE INDEX uq_stored_file_path ON common.stored_file USING btree (file_path) |
| finance.credit_note | CREATE UNIQUE INDEX credit_note_pkey ON finance.credit_note USING btree (id) |
| finance.credit_note | CREATE UNIQUE INDEX credit_note_credit_note_no_key ON finance.credit_note USING btree (credit_note_no) |
| finance.daily_course_summary | CREATE UNIQUE INDEX daily_course_summary_pkey ON finance.daily_course_summary USING btree (id) |
| finance.daily_course_summary | CREATE UNIQUE INDEX uq_daily_course_summary ON finance.daily_course_summary USING btree (summary_on, course_code, income_type) |
| finance.daily_summary | CREATE UNIQUE INDEX daily_summary_pkey ON finance.daily_summary USING btree (id) |
| finance.daily_summary | CREATE UNIQUE INDEX daily_summary_summary_on_key ON finance.daily_summary USING btree (summary_on) |
| finance.expense | CREATE UNIQUE INDEX expense_pkey ON finance.expense USING btree (id) |
| finance.expense | CREATE UNIQUE INDEX uq_expense_source_ref ON finance.expense USING btree (source_ref) WHERE (source_ref IS NOT NULL) |
| finance.instalment | CREATE UNIQUE INDEX instalment_pkey ON finance.instalment USING btree (id) |
| finance.instalment | CREATE UNIQUE INDEX uq_instalment_invoice_no ON finance.instalment USING btree (invoice_id, instalment_no) |
| finance.invoice | CREATE UNIQUE INDEX invoice_pkey ON finance.invoice USING btree (id) |
| finance.invoice | CREATE UNIQUE INDEX invoice_invoice_no_key ON finance.invoice USING btree (invoice_no) |
| finance.invoice | CREATE UNIQUE INDEX uq_invoice_active_source_ref ON finance.invoice USING btree (source_ref) WHERE (status <> 'CANCELLED'::text) |
| finance.invoice_line | CREATE UNIQUE INDEX invoice_line_pkey ON finance.invoice_line USING btree (id) |
| finance.learner_account | CREATE UNIQUE INDEX learner_account_pkey ON finance.learner_account USING btree (id) |
| finance.learner_account | CREATE UNIQUE INDEX learner_account_learner_id_key ON finance.learner_account USING btree (learner_id) |
| finance.learner_account | CREATE UNIQUE INDEX uq_learner_account_learner_email ON finance.learner_account USING btree (lower(learner_email)) WHERE ((learner_email IS NOT NULL) AND (btrim(learner_email) <> ''::text)) |
| finance.number_series | CREATE UNIQUE INDEX number_series_pkey ON finance.number_series USING btree (id) |
| finance.number_series | CREATE UNIQUE INDEX number_series_series_key_key ON finance.number_series USING btree (series_key) |
| finance.payment | CREATE UNIQUE INDEX payment_pkey ON finance.payment USING btree (id) |
| finance.payment | CREATE UNIQUE INDEX payment_receipt_no_key ON finance.payment USING btree (receipt_no) |
| finance.payment | CREATE UNIQUE INDEX payment_request_key_key ON finance.payment USING btree (request_key) |
| finance.payroll | CREATE UNIQUE INDEX payroll_pkey ON finance.payroll USING btree (id) |
| finance.payroll | CREATE UNIQUE INDEX uq_payroll_instructor_month ON finance.payroll USING btree (instructor_id, month) |
| finance.processed_lesson | CREATE UNIQUE INDEX processed_lesson_pkey ON finance.processed_lesson USING btree (lesson_id) |
| finance.report_share | CREATE UNIQUE INDEX report_share_pkey ON finance.report_share USING btree (id) |
| finance.report_share | CREATE UNIQUE INDEX report_share_token_hash_key ON finance.report_share USING btree (token_hash) |
| finance.teaching_entry | CREATE UNIQUE INDEX teaching_entry_pkey ON finance.teaching_entry USING btree (id) |
| finance.teaching_entry | CREATE UNIQUE INDEX teaching_entry_lesson_id_key ON finance.teaching_entry USING btree (lesson_id) |
| fleet.breakdown | CREATE UNIQUE INDEX breakdown_pkey ON fleet.breakdown USING btree (id) |
| fleet.breakdown | CREATE UNIQUE INDEX breakdown_breakdown_no_key ON fleet.breakdown USING btree (breakdown_no) |
| fleet.breakdown | CREATE UNIQUE INDEX uq_breakdown_unresolved_vehicle ON fleet.breakdown USING btree (vehicle_id) WHERE (status <> 'RESOLVED'::text) |
| fleet.fuel_log | CREATE UNIQUE INDEX fuel_log_pkey ON fleet.fuel_log USING btree (id) |
| fleet.service_record | CREATE UNIQUE INDEX service_record_pkey ON fleet.service_record USING btree (id) |
| fleet.traffic_fine | CREATE UNIQUE INDEX traffic_fine_pkey ON fleet.traffic_fine USING btree (id) |
| fleet.traffic_fine | CREATE UNIQUE INDEX traffic_fine_challan_no_key ON fleet.traffic_fine USING btree (challan_no) |
| fleet.vehicle | CREATE UNIQUE INDEX vehicle_pkey ON fleet.vehicle USING btree (id) |
| fleet.vehicle | CREATE UNIQUE INDEX vehicle_code_key ON fleet.vehicle USING btree (code) |
| fleet.vehicle | CREATE UNIQUE INDEX vehicle_registration_no_key ON fleet.vehicle USING btree (registration_no) |
| fleet.vehicle_document | CREATE UNIQUE INDEX vehicle_document_pkey ON fleet.vehicle_document USING btree (id) |
| fleet.vehicle_document | CREATE UNIQUE INDEX uq_vehicle_document_current ON fleet.vehicle_document USING btree (vehicle_id, doc_type) WHERE ((is_current = true) AND (doc_type <> 'OTHER'::text)) |
| fleet.vehicle_monthly_cost | CREATE UNIQUE INDEX vehicle_monthly_cost_pkey ON fleet.vehicle_monthly_cost USING btree (id) |
| fleet.vehicle_monthly_cost | CREATE UNIQUE INDEX uq_vehicle_monthly_cost_vehicle_month ON fleet.vehicle_monthly_cost USING btree (vehicle_id, month) |
| fleet.vehicle_usage_log | CREATE UNIQUE INDEX vehicle_usage_log_pkey ON fleet.vehicle_usage_log USING btree (id) |
| fleet.vehicle_usage_log | CREATE UNIQUE INDEX uq_vehicle_usage_log_lesson_id ON fleet.vehicle_usage_log USING btree (lesson_id) WHERE (lesson_id IS NOT NULL) |
| learner.course | CREATE UNIQUE INDEX course_pkey ON learner.course USING btree (id) |
| learner.course | CREATE UNIQUE INDEX uq_course_code ON learner.course USING btree (code) |
| learner.enquiry | CREATE UNIQUE INDEX enquiry_pkey ON learner.enquiry USING btree (id) |
| learner.enquiry | CREATE UNIQUE INDEX uq_enquiry_no ON learner.enquiry USING btree (enquiry_no) |
| learner.enquiry_follow_up | CREATE UNIQUE INDEX enquiry_follow_up_pkey ON learner.enquiry_follow_up USING btree (id) |
| learner.enrolment | CREATE UNIQUE INDEX enrolment_pkey ON learner.enrolment USING btree (id) |
| learner.enrolment | CREATE UNIQUE INDEX uq_enrolment_no ON learner.enrolment USING btree (enrolment_no) |
| learner.enrolment | CREATE UNIQUE INDEX uq_enrolment_form_token_hash ON learner.enrolment USING btree (form_token_hash) WHERE (form_token_hash IS NOT NULL) |
| learner.enrolment | CREATE UNIQUE INDEX uq_enrolment_open_learner_course ON learner.enrolment USING btree (learner_id, course_code) WHERE ((status = ANY (ARRAY['DRAFT'::text, 'AWAITING_SIGNATURE'::text, 'ACTIVE'::text])) AND (course_code <> 'REFRESHER'::text)) |
| learner.government_fee | CREATE UNIQUE INDEX government_fee_pkey ON learner.government_fee USING btree (id) |
| learner.government_fee | CREATE UNIQUE INDEX uq_government_fee_request_key ON learner.government_fee USING btree (request_key) |
| learner.government_fee | CREATE UNIQUE INDEX uq_government_fee_source_ref ON learner.government_fee USING btree (source_ref) |
| learner.learner | CREATE UNIQUE INDEX learner_pkey ON learner.learner USING btree (id) |
| learner.learner | CREATE UNIQUE INDEX uq_learner_no ON learner.learner USING btree (learner_no) |
| learner.learner | CREATE UNIQUE INDEX uq_learner_email_present ON learner.learner USING btree (lower(email)) WHERE (email IS NOT NULL) |
| learner.learner_document | CREATE UNIQUE INDEX learner_document_pkey ON learner.learner_document USING btree (id) |
| learner.licence_case | CREATE UNIQUE INDEX licence_case_pkey ON learner.licence_case USING btree (id) |
| learner.licence_case | CREATE UNIQUE INDEX uq_licence_case_learner_vehicle ON learner.licence_case USING btree (learner_id, vehicle_type) |
| learner.licence_stage_log | CREATE UNIQUE INDEX licence_stage_log_pkey ON learner.licence_stage_log USING btree (id) |
| learner.review | CREATE UNIQUE INDEX review_pkey ON learner.review USING btree (id) |
| learner.rto_test | CREATE UNIQUE INDEX rto_test_pkey ON learner.rto_test USING btree (id) |
| learner.rto_test | CREATE UNIQUE INDEX uq_rto_test_open_case_type ON learner.rto_test USING btree (licence_case_id, test_type) WHERE (status = 'BOOKED'::text) |
| learner.scheduling_request | CREATE UNIQUE INDEX scheduling_request_pkey ON learner.scheduling_request USING btree (id) |
| training.bookable_vehicle | CREATE UNIQUE INDEX bookable_vehicle_pkey ON training.bookable_vehicle USING btree (id) |
| training.bookable_vehicle | CREATE UNIQUE INDEX bookable_vehicle_vehicle_id_key ON training.bookable_vehicle USING btree (vehicle_id) |
| training.calendar_hold | CREATE UNIQUE INDEX calendar_hold_pkey ON training.calendar_hold USING btree (id) |
| training.calendar_hold | CREATE UNIQUE INDEX uq_calendar_hold_source ON training.calendar_hold USING btree (source_ref, person_type, person_id) |
| training.call_log | CREATE UNIQUE INDEX call_log_pkey ON training.call_log USING btree (id) |
| training.call_log | CREATE UNIQUE INDEX call_log_request_key_key ON training.call_log USING btree (request_key) |
| training.call_task | CREATE UNIQUE INDEX call_task_pkey ON training.call_task USING btree (id) |
| training.call_task | CREATE UNIQUE INDEX uq_call_task_open ON training.call_task USING btree (lesson_id) WHERE (status = ANY (ARRAY['PENDING'::text, 'NO_ANSWER'::text, 'CALLBACK'::text, 'CALLED'::text])) |
| training.class_booking | CREATE UNIQUE INDEX class_booking_pkey ON training.class_booking USING btree (id) |
| training.class_booking | CREATE UNIQUE INDEX uq_class_booking_active ON training.class_booking USING btree (session_id, learner_id) WHERE (status <> 'CANCELLED'::text) |
| training.class_session | CREATE UNIQUE INDEX class_session_pkey ON training.class_session USING btree (id) |
| training.instructor | CREATE UNIQUE INDEX instructor_pkey ON training.instructor USING btree (id) |
| training.instructor | CREATE UNIQUE INDEX instructor_code_key ON training.instructor USING btree (code) |
| training.instructor | CREATE UNIQUE INDEX uq_instructor_email_lower ON training.instructor USING btree (lower(email)) |
| training.instructor_leave | CREATE UNIQUE INDEX instructor_leave_pkey ON training.instructor_leave USING btree (id) |
| training.instructor_rate | CREATE UNIQUE INDEX instructor_rate_pkey ON training.instructor_rate USING btree (id) |
| training.instructor_rate | CREATE UNIQUE INDEX uq_instructor_rate_date ON training.instructor_rate USING btree (instructor_id, from_date) |
| training.instructor_shift | CREATE UNIQUE INDEX instructor_shift_pkey ON training.instructor_shift USING btree (id) |
| training.learner_skill | CREATE UNIQUE INDEX learner_skill_pkey ON training.learner_skill USING btree (id) |
| training.learner_skill | CREATE UNIQUE INDEX uq_learner_skill ON training.learner_skill USING btree (learner_id, vehicle_type, skill_code) |
| training.lesson | CREATE UNIQUE INDEX lesson_pkey ON training.lesson USING btree (id) |
| training.lesson | CREATE UNIQUE INDEX lesson_lesson_no_key ON training.lesson USING btree (lesson_no) |
| training.lesson | CREATE UNIQUE INDEX uq_lesson_open_test ON training.lesson USING btree (rto_test_id) WHERE ((kind = 'TEST_DAY'::text) AND (status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text]))) |
| training.lesson | CREATE UNIQUE INDEX uq_lesson_open_trial ON training.lesson USING btree (enquiry_id) WHERE ((kind = 'TRIAL'::text) AND (status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text]))) |
| training.lesson_change_log | CREATE UNIQUE INDEX lesson_change_log_pkey ON training.lesson_change_log USING btree (id) |
| training.lesson_feedback | CREATE UNIQUE INDEX lesson_feedback_pkey ON training.lesson_feedback USING btree (id) |
| training.lesson_feedback | CREATE UNIQUE INDEX uq_lesson_feedback_lesson ON training.lesson_feedback USING btree (lesson_id) |
| training.lesson_note | CREATE UNIQUE INDEX lesson_note_pkey ON training.lesson_note USING btree (id) |
| training.lesson_note | CREATE UNIQUE INDEX uq_lesson_note_lesson ON training.lesson_note USING btree (lesson_id) |
| training.lesson_package | CREATE UNIQUE INDEX lesson_package_pkey ON training.lesson_package USING btree (id) |
| training.lesson_package | CREATE UNIQUE INDEX lesson_package_enrolment_id_key ON training.lesson_package USING btree (enrolment_id) |
| training.lesson_skill | CREATE UNIQUE INDEX lesson_skill_pkey ON training.lesson_skill USING btree (id) |
| training.lesson_skill | CREATE UNIQUE INDEX uq_lesson_skill_note_code ON training.lesson_skill USING btree (lesson_note_id, skill_code) |
| training.mock_answer | CREATE UNIQUE INDEX mock_answer_pkey ON training.mock_answer USING btree (id) |
| training.mock_answer | CREATE UNIQUE INDEX uq_mock_answer_no ON training.mock_answer USING btree (mock_test_id, question_no) |
| training.mock_test | CREATE UNIQUE INDEX mock_test_pkey ON training.mock_test USING btree (id) |
| training.mock_test | CREATE UNIQUE INDEX uq_mock_test_started ON training.mock_test USING btree (learner_id, vehicle_type) WHERE (status = 'STARTED'::text) |
| training.progress_package_copy | CREATE UNIQUE INDEX progress_package_copy_pkey ON training.progress_package_copy USING btree (id) |
| training.progress_package_copy | CREATE UNIQUE INDEX uq_progress_pkg_enrolment ON training.progress_package_copy USING btree (enrolment_id) |
| training.question | CREATE UNIQUE INDEX question_pkey ON training.question USING btree (id) |
| training.question | CREATE UNIQUE INDEX uq_question_code ON training.question USING btree (code) |
| training.readiness | CREATE UNIQUE INDEX readiness_pkey ON training.readiness USING btree (id) |
| training.readiness | CREATE UNIQUE INDEX uq_readiness_learner_vehicle ON training.readiness USING btree (learner_id, vehicle_type) |
| training.skill | CREATE UNIQUE INDEX skill_pkey ON training.skill USING btree (id) |
| training.skill | CREATE UNIQUE INDEX uq_skill_vehicle_code ON training.skill USING btree (vehicle_type, code) |
| training.vehicle_block | CREATE UNIQUE INDEX vehicle_block_pkey ON training.vehicle_block USING btree (id) |
| training.vehicle_block | CREATE UNIQUE INDEX uq_vehicle_block_source ON training.vehicle_block USING btree (vehicle_id, source_ref) |
| public.email_tokens | CREATE UNIQUE INDEX email_tokens_pkey ON public.email_tokens USING btree (id) |
| public.email_tokens | CREATE UNIQUE INDEX email_tokens_token_hash_key ON public.email_tokens USING btree (token_hash) |
| public.oauth_accounts | CREATE UNIQUE INDEX oauth_accounts_pkey ON public.oauth_accounts USING btree (id) |
| public.oauth_accounts | CREATE UNIQUE INDEX oauth_accounts_provider_provider_user_id_key ON public.oauth_accounts USING btree (provider, provider_user_id) |
| public.oauth_accounts | CREATE UNIQUE INDEX oauth_accounts_user_id_provider_key ON public.oauth_accounts USING btree (user_id, provider) |
| public.refresh_tokens | CREATE UNIQUE INDEX refresh_tokens_pkey ON public.refresh_tokens USING btree (id) |
| public.refresh_tokens | CREATE UNIQUE INDEX refresh_tokens_token_hash_key ON public.refresh_tokens USING btree (token_hash) |
| public.roles | CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (id) |
| public.roles | CREATE UNIQUE INDEX roles_name_key ON public.roles USING btree (name) |
| public.user_roles | CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (user_id, role_id) |
| public.users | CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id) |
| public.users | CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email) |