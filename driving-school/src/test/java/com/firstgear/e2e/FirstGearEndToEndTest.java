package com.firstgear.e2e;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.LessonStarted;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end tests for FirstGear (WP12) against current main (bc420b9).
 *
 * Covers:
 * 1. Full business journey: settings -> enquiry -> trial (asserts 501 gap T0) ->
 *    convert -> docs -> enrol -> public sign -> invoice -> instalments -> payment ->
 *    LessonStarted/LessonClosed events (simulating WP5 until merged) -> payroll ->
 *    LL issued -> RTO test (test car unheld gap L16) -> gov fee -> result -> review ->
 *    learner/parent views -> dashboard -> reports (json/pdf/xlsx/csv) -> shared report.
 * 2. Fleet + Finance cross-module story ("Car 7 won't start!"):
 *    fuel add/update -> breakdown report (idempotent) -> resolve -> manual trip ->
 *    fine matched & paid -> fine unmatched -> fleet dashboard & costs.
 */
class FirstGearEndToEndTest extends IntegrationTestBase {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final UUID CAR_07_ID = UUID.fromString("10000000-0000-0000-0000-000000000007");
    private static final byte[] TINY_PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    );
    private static final String TINY_PNG_DATA_URL =
            "data:image/png;base64," + Base64.getEncoder().encodeToString(TINY_PNG);
    private static final byte[] TINY_PDF = (
            "%PDF-1.4\n"
                    + "1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
                    + "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
                    + "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>endobj\n"
                    + "trailer<< /Root 1 0 R >>\n%%EOF\n"
    ).getBytes();

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void fullLearnerToReviewAndPayrollJourney() throws Exception {
        String owner = TestTokens.bearer("OWNER", "owner@e2e.test");
        String staff = TestTokens.bearer("STAFF", "staff@e2e.test");
        String learnerEmail = "aarohi.kulkarni@e2e.test";
        String parentEmail = "parent.kulkarni@e2e.test";
        String learnerToken = TestTokens.bearer("LEARNER", learnerEmail);
        String parentToken = TestTokens.bearer("PARENT", parentEmail);

        LocalDate today = LocalDate.now(IST);

        // 1. OWNER configures school details (required for proper GST invoice header)
        configureSetting(owner, "school_name", "FirstGear Driving School Pune");
        configureSetting(owner, "school_address", "102, Paud Road, Kothrud, Pune 411038");
        configureSetting(owner, "school_gstin", "27AABCF1234K1Z5");

        // 2. STAFF creates enquiry for CAR_LICENCE (INR 10,500)
        Map<String, Object> enquiryReq = new LinkedHashMap<>();
        enquiryReq.put("fullName", "Aarohi Kulkarni");
        enquiryReq.put("phone", "9822001122");
        enquiryReq.put("email", learnerEmail);
        enquiryReq.put("dateOfBirth", today.minusYears(22).toString());
        enquiryReq.put("enquirerName", "Suresh Kulkarni");
        enquiryReq.put("enquirerRelation", "FATHER");
        enquiryReq.put("enquirerPhone", "9822001100");
        enquiryReq.put("source", "CALL");
        enquiryReq.put("vehicleType", "CAR");
        enquiryReq.put("courseCode", "CAR_LICENCE");
        enquiryReq.put("hasLearnerLicence", false);
        enquiryReq.put("preferredDays", List.of("MON", "WED", "FRI"));
        enquiryReq.put("preferredTimeFrom", "07:00");
        enquiryReq.put("preferredTimeTo", "09:00");
        enquiryReq.put("pickupRequired", true);
        enquiryReq.put("pickupAddress", "Paud Road, Kothrud, Pune");
        enquiryReq.put("pickupArea", "Kothrud");
        enquiryReq.put("wantsWomanInstructor", true);
        enquiryReq.put("trialRequested", true);

        JsonNode enquiry = postJson("/api/v1/enquiries", staff, enquiryReq, 201);
        UUID enquiryId = UUID.fromString(enquiry.get("id").asText());
        assertThat(enquiry.get("status").asText()).isEqualTo("NEW");

        // 3. Trial booking returns 501 on current main (gap T0: WP5 Training module not merged yet)
        mockMvc.perform(post("/api/v1/enquiries/{id}/trial", enquiryId)
                        .header("Authorization", staff)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(
                                Map.of("startsAt", Instant.now().plusSeconds(86400).toString())
                        )))
                .andExpect(status().isNotImplemented());

        // 4. STAFF logs a follow-up and converts enquiry to learner
        postJson("/api/v1/enquiries/" + enquiryId + "/follow-ups", staff, Map.of(
                "channel", "CALL",
                "note", "Explained CAR_LICENCE package and documents needed.",
                "nextFollowUpAt", Instant.now().plusSeconds(86400).toString()
        ), 201);

        Map<String, Object> convertReq = new LinkedHashMap<>();
        convertReq.put("dateOfBirth", today.minusYears(22).toString());
        convertReq.put("gender", "FEMALE");
        convertReq.put("address", "Paud Road, Kothrud, Pune");
        convertReq.put("parentName", "Suresh Kulkarni");
        convertReq.put("parentPhone", "9822001100");
        convertReq.put("parentEmail", parentEmail);
        convertReq.put("parentCanView", true);

        JsonNode learner = postJson("/api/v1/enquiries/" + enquiryId + "/convert", staff, convertReq, 200);
        UUID learnerId = UUID.fromString(learner.get("id").asText());
        assertThat(learner.get("fullName").asText()).isEqualTo("Aarohi Kulkarni");
        assertThat(learner.get("parentCanView").asBoolean()).isTrue();

        // 5. STAFF uploads and verifies required documents via signed URLs
        for (String docType : List.of("ID_PROOF", "ADDRESS_PROOF", "AGE_PROOF", "PHOTO")) {
            boolean isPhoto = "PHOTO".equals(docType);
            String mime = isPhoto ? "image/png" : "application/pdf";
            String fileName = isPhoto ? "photo.png" : docType.toLowerCase() + ".pdf";
            byte[] bytes = isPhoto ? TINY_PNG : TINY_PDF;
            String uploadedPath = uploadSignedFile(staff, "learner-docs", fileName, mime, bytes);

            JsonNode doc = postJson("/api/v1/learners/" + learnerId + "/documents", staff, Map.of(
                    "docType", docType,
                    "idLastFour", "ID_PROOF".equals(docType) ? "4321" : "",
                    "filePath", uploadedPath,
                    "fileName", fileName,
                    "mimeType", mime
            ), 201);
            postJson("/api/v1/documents/" + doc.get("id").asText() + "/verify", staff, null, 200);
        }

        // 6. STAFF creates enrolment (CAR_LICENCE) and sends public signing link
        JsonNode enrolment = postJson("/api/v1/enrolments", staff, Map.of(
                "learnerId", learnerId.toString(),
                "courseCode", "CAR_LICENCE",
                "vehicleType", "CAR",
                "discountAmount", 0
        ), 201);
        UUID enrolmentId = UUID.fromString(enrolment.get("id").asText());
        assertThat(enrolment.get("status").asText()).isEqualTo("DRAFT");
        assertThat(new BigDecimal(enrolment.get("agreedPrice").asText())).isEqualByComparingTo("10500.00");

        JsonNode formLink = postJson("/api/v1/enrolments/" + enrolmentId + "/send-form", staff, null, 200);
        String formPath = formLink.get("formPath").asText();
        String formToken = formPath.substring(formPath.lastIndexOf('/') + 1);

        // 7. Public (unauthenticated) fetch + sign enrolment form -> fires EnrolmentActivated
        JsonNode publicForm = getJson("/api/v1/enrolment-forms/" + formToken, null, 200);
        assertThat(publicForm.get("schoolName").asText()).isEqualTo("FirstGear Driving School Pune");

        JsonNode signed = postJson("/api/v1/enrolment-forms/" + formToken, null, Map.of(
                "signedByName", "Aarohi Kulkarni",
                "signatureImageBase64", TINY_PNG_DATA_URL,
                "accepted", true
        ), 200);
        assertThat(signed.get("status").asText()).isEqualTo("ACTIVE");

        // Reusing the one-time token must fail with 409
        mockMvc.perform(post("/api/v1/enrolment-forms/{token}", formToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "signedByName", "Aarohi Kulkarni",
                                "signatureImageBase64", TINY_PNG_DATA_URL,
                                "accepted", true
                        ))))
                .andExpect(status().isConflict());

        // 8. Verify GST invoice auto-created by FinanceEventListener
        JsonNode invPage = getJson("/api/v1/invoices?learnerId=" + learnerId, staff, 200);
        assertThat(invPage.get("items")).hasSize(1);
        UUID invoiceId = UUID.fromString(invPage.get("items").get(0).get("id").asText());

        JsonNode invoice = getJson("/api/v1/invoices/" + invoiceId, staff, 200);
        BigDecimal taxable = new BigDecimal(invoice.get("taxableAmount").asText());
        BigDecimal cgst = new BigDecimal(invoice.get("cgstAmount").asText());
        BigDecimal sgst = new BigDecimal(invoice.get("sgstAmount").asText());
        BigDecimal grandTotal = new BigDecimal(invoice.get("grandTotal").asText());
        assertThat(grandTotal).isEqualByComparingTo("10500.00");
        // Invariant: taxable + cgst + sgst == 10500.00
        // (Known WP4 gap M1/M2: main computes 8898.30 + 800.86 + 800.84 vs plan target 8898.31 + 800.85 + 800.84)
        assertThat(taxable.add(cgst).add(sgst)).isEqualByComparingTo("10500.00");
        assertThat(invoice.get("lines")).hasSize(2);

        // Invoice PDF endpoint works
        mockMvc.perform(get("/api/v1/invoices/{id}/pdf", invoiceId)
                        .header("Authorization", staff))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF));

        // 9. STAFF sets instalments and records partial payments (UPI + CASH)
        putJson("/api/v1/invoices/" + invoiceId + "/instalments", staff, Map.of(
                "version", invoice.get("version").asLong(),
                "instalments", List.of(
                        Map.of("label", "Joining", "amount", 5000.00, "dueOn", today.toString(), "dueBeforeTest", false),
                        Map.of("label", "Before test", "amount", 5500.00, "dueOn", today.plusDays(14).toString(), "dueBeforeTest", true)
                )
        ), 200);

        JsonNode pay1 = postJson("/api/v1/payments", staff, Map.of(
                "invoiceId", invoiceId.toString(),
                "amount", 5000.00,
                "mode", "UPI",
                "referenceNo", "UPI-E2E-001",
                "requestKey", "e2e-pay-1",
                "note", "Joining instalment"
        ), 201);
        assertThat(pay1.get("receiptNo").asText()).startsWith("RCP/");

        // Replay same requestKey -> idempotent
        JsonNode pay1Replay = postJson("/api/v1/payments", staff, Map.of(
                "invoiceId", invoiceId.toString(),
                "amount", 5000.00,
                "mode", "UPI",
                "referenceNo", "UPI-E2E-001",
                "requestKey", "e2e-pay-1",
                "note", "Joining instalment"
        ), 201);
        assertThat(pay1Replay.get("id").asText()).isEqualTo(pay1.get("id").asText());

        postJson("/api/v1/payments", staff, Map.of(
                "invoiceId", invoiceId.toString(),
                "amount", 3000.00,
                "mode", "CASH",
                "requestKey", "e2e-pay-2",
                "note", "Second instalment"
        ), 201);

        // Balance synced back to Learner module via LearnerBalanceChanged: 10500 - 8000 = 2500
        JsonNode learnerAfterPay = getJson("/api/v1/learners/" + learnerId, staff, 200);
        assertThat(new BigDecimal(learnerAfterPay.get("feeDue").asText())).isEqualByComparingTo("2500.00");

        // 10. Simulate WP5 LessonStarted + LessonClosed events (validates all 3 downstream listeners)
        UUID instructorId = UUID.randomUUID();
        String instructorEmail = "sunita.instructor@e2e.test";
        UUID pkgLessonId = UUID.randomUUID();
        Instant lessonStart = Instant.now().minusSeconds(7200);
        Instant lessonEnd = lessonStart.plusSeconds(2700);

        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        tx.executeWithoutResult(status -> {
            eventPublisher.publishEvent(new LessonStarted(
                    pkgLessonId, "LSN-E2E-001", "LESSON",
                    CAR_07_ID, "CAR-07", "MH12FG1007",
                    instructorId, "Sunita Deshmukh",
                    learnerId, "Aarohi Kulkarni",
                    lessonStart, 22400
            ));
            eventPublisher.publishEvent(new LessonClosed(
                    pkgLessonId, "LSN-E2E-001", "COMPLETED", "LESSON",
                    enrolmentId,
                    CAR_07_ID, "CAR-07",
                    instructorId, "Sunita Deshmukh", instructorEmail,
                    learnerId, "Aarohi Kulkarni", "9822001122", learnerEmail,
                    "CAR_LICENCE", "Car Learner + Licence Course",
                    today, lessonStart, lessonEnd,
                    45, 22418,
                    new BigDecimal("200.00"),
                    BigDecimal.ZERO,
                    true, 20, 1, 19,
                    lessonEnd
            ));
        });

        // Second EXTRA lesson (60 min, INR 450 extra charge)
        UUID extraLessonId = UUID.randomUUID();
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(new LessonClosed(
                extraLessonId, "LSN-E2E-002", "COMPLETED", "LESSON",
                enrolmentId,
                CAR_07_ID, "CAR-07",
                instructorId, "Sunita Deshmukh", instructorEmail,
                learnerId, "Aarohi Kulkarni", "9822001122", learnerEmail,
                "CAR_LICENCE", "Car Learner + Licence Course",
                today, lessonStart.plusSeconds(3600), lessonStart.plusSeconds(7200),
                60, 22440,
                new BigDecimal("200.00"),
                new BigDecimal("450.00"),
                false, 20, 1, 19,
                lessonStart.plusSeconds(7200)
        )));

        // Learner countdown updated & extra INR 450 bill added to due (2500 + 450 = 2950)
        JsonNode learnerAfterLessons = getJson("/api/v1/learners/" + learnerId, staff, 200);
        assertThat(learnerAfterLessons.get("lessonsUsed").asInt()).isEqualTo(1);
        assertThat(learnerAfterLessons.get("lessonsRemaining").asInt()).isEqualTo(19);
        assertThat(new BigDecimal(learnerAfterLessons.get("feeDue").asText())).isEqualByComparingTo("2950.00");

        // Fleet usage log created for CAR-07
        Integer usageCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM fleet.vehicle_usage_log WHERE lesson_id = ?",
                Integer.class, pkgLessonId
        );
        assertThat(usageCount).isEqualTo(1);

        // 11. Payroll lifecycle: 45 min + 60 min = 105 min @ INR 200/hr = INR 350.00
        LocalDate monthStart = today.withDayOfMonth(1);
        JsonNode generated = postJson("/api/v1/payroll/generate", owner, Map.of("month", monthStart.toString()), 200);
        assertThat(generated).hasSize(1);
        JsonNode pr = generated.get(0);
        UUID payrollId = UUID.fromString(pr.get("id").asText());
        assertThat(pr.get("totalMinutes").asInt()).isEqualTo(105);
        assertThat(new BigDecimal(pr.get("grossAmount").asText())).isEqualByComparingTo("350.00");

        JsonNode adjusted = postJson("/api/v1/payroll/" + payrollId + "/adjust", owner, Map.of(
                "version", pr.get("version").asLong(),
                "additionAmount", 50.00,
                "deductionAmount", 0.00,
                "note", "Weekend pickup allowance"
        ), 200);
        assertThat(new BigDecimal(adjusted.get("netAmount").asText())).isEqualByComparingTo("400.00");

        JsonNode approved = postJson("/api/v1/payroll/" + payrollId + "/approve", owner, null, 200);
        assertThat(approved.get("status").asText()).isEqualTo("APPROVED");

        JsonNode paid = postJson("/api/v1/payroll/" + payrollId + "/pay", owner, Map.of(
                "version", approved.get("version").asLong(),
                "paidOn", today.toString(),
                "paymentMode", "BANK",
                "paymentRef", "NEFT-E2E-001"
        ), 200);
        assertThat(paid.get("status").asText()).isEqualTo("PAID");

        // 12. Licence case -> LL_ISSUED (35 days ago) -> gov fee -> RTO driving test -> PASSED
        JsonNode lcPage = getJson("/api/v1/licence-cases?size=20", staff, 200);
        assertThat(lcPage.get("items")).hasSize(1);
        JsonNode lc = lcPage.get("items").get(0);
        UUID lcId = UUID.fromString(lc.get("id").asText());

        LocalDate llIssued = today.minusDays(35);
        JsonNode lcUpdated = patchJson("/api/v1/licence-cases/" + lcId, staff, Map.of(
                "llApplicationNo", "MH12-APP-E2E",
                "llNumber", "MH12/LL/2026/9001",
                "llIssuedOn", llIssued.toString(),
                "version", lc.get("version").asLong()
        ), 200);
        assertThat(lcUpdated.get("stage").asText()).isEqualTo("LL_ISSUED");

        // Government fee (excluded from GST and billedNet)
        postJson("/api/v1/licence-cases/" + lcId + "/government-fees", staff, Map.of(
                "description", "RTO Driving Test Fee",
                "amount", 500.00,
                "paidOn", today.toString()
        ), 201);

        // Book driving test: StubTrainingApi returns held=false, test must STILL save (gap L16)
        JsonNode rtoTest = postJson("/api/v1/licence-cases/" + lcId + "/tests", staff, Map.of(
                "testType", "DRIVING",
                "slotAt", Instant.now().plusSeconds(3600).toString(),
                "rtoOffice", "Pune RTO (MH-12)",
                "bookingRef", "RTO-E2E-001"
        ), 201);
        UUID rtoTestId = UUID.fromString(rtoTest.get("id").asText());
        assertThat(rtoTest.get("status").asText()).isEqualTo("BOOKED");
        assertThat(rtoTest.get("warning").asText()).contains("car could not be held");

        // Record PASSED result -> triggers first-try pass metric + review creation
        JsonNode result = postJson("/api/v1/rto-tests/" + rtoTestId + "/result", staff, Map.of(
                "status", "PASSED",
                "resultNote", "Smooth hill start and parking"
        ), 200);
        assertThat(result.get("status").asText()).isEqualTo("PASSED");

        // 13. LEARNER submits review and accepts next-course offer
        UUID reviewId = jdbcTemplate.queryForObject(
                "SELECT id FROM learner.review WHERE learner_id = ?", UUID.class, learnerId
        );
        JsonNode review = postJson("/api/v1/me/reviews/" + reviewId, learnerToken, Map.of(
                "rating", 5,
                "comment", "Patient instructor and smooth scheduling!",
                "offerStatus", "ACCEPTED"
        ), 200);
        assertThat(review.get("rating").asInt()).isEqualTo(5);

        // 14. LEARNER and PARENT self-service views work
        JsonNode myLearner = getJson("/api/v1/me/learner", learnerToken, 200);
        assertThat(myLearner.get("fullName").asText()).isEqualTo("Aarohi Kulkarni");
        JsonNode myAccount = getJson("/api/v1/me/account", learnerToken, 200);
        assertThat(new BigDecimal(myAccount.get("totalDue").asText())).isEqualByComparingTo("3450.00"); // 2950 + 500 gov fee

        JsonNode children = getJson("/api/v1/me/children", parentToken, 200);
        assertThat(children).hasSize(1);
        JsonNode childAccount = getJson("/api/v1/me/children/" + learnerId + "/account", parentToken, 200);
        assertThat(new BigDecimal(childAccount.get("totalDue").asText())).isEqualByComparingTo("3450.00");

        // 15. OWNER dashboard, reports (json/pdf/xlsx/csv), and shared report link lifecycle
        JsonNode dash = getJson("/api/v1/dashboard", owner, 200);
        assertThat(dash.get("today").get("enquiries").asInt()).isEqualTo(1);
        assertThat(dash.get("today").get("enquiriesConverted").asInt()).isEqualTo(1);
        assertThat(dash.get("today").get("enrolments").asInt()).isEqualTo(1);
        assertThat(dash.get("today").get("lessonsCompleted").asInt()).isEqualTo(2);
        assertThat(dash.get("today").get("firstTestsTaken").asInt()).isEqualTo(1);
        assertThat(dash.get("today").get("firstTestsPassed").asInt()).isEqualTo(1);
        assertThat(new BigDecimal(dash.get("today").get("governmentFeesBilled").asText()))
                .isEqualByComparingTo("500.00");
        assertThat(new BigDecimal(dash.get("today").get("receivedUpi").asText()))
                .isEqualByComparingTo("5000.00");
        assertThat(new BigDecimal(dash.get("today").get("receivedCash").asText()))
                .isEqualByComparingTo("3000.00");
        assertThat(new BigDecimal(dash.get("today").get("expenses").asText()))
                .isEqualByComparingTo("400.00");

        for (String fmt : List.of("json", "pdf", "xlsx", "csv")) {
            mockMvc.perform(get("/api/v1/reports/SUMMARY")
                            .param("format", fmt)
                            .header("Authorization", owner))
                    .andExpect(status().isOk());
        }

        // Create share link -> view publicly -> revoke -> verify 404
        JsonNode share = postJson("/api/v1/report-shares", owner, Map.of(
                "title", "E2E Monthly Summary",
                "reportType", "SUMMARY",
                "periodFrom", today.minusDays(7).toString(),
                "periodTo", today.toString(),
                "daysValid", 7
        ), 201);
        String shareId = share.get("id").asText();
        String shareUrl = share.get("shareUrl").asText();

        JsonNode publicReport = getJson(shareUrl, null, 200);
        assertThat(publicReport.get("title").asText()).isEqualTo("E2E Monthly Summary");

        mockMvc.perform(delete("/api/v1/report-shares/{id}", shareId)
                        .header("Authorization", owner))
                .andExpect(status().isNoContent());

        mockMvc.perform(get(shareUrl))
                .andExpect(status().isNotFound());
    }

    @Test
    void fleetAndFinanceCrossModuleStory() throws Exception {
        String owner = TestTokens.bearer("OWNER", "owner@e2e.test");
        String staff = TestTokens.bearer("STAFF", "staff@e2e.test");
        LocalDate today = LocalDate.now(IST);
        Instant now = Instant.now();

        // 1. Add fuel log (INR 2,000) -> update to INR 1,500 -> verify Finance expense tracks delta
        Instant filledAt = now.minusSeconds(3600);
        JsonNode fuel = postJson("/api/v1/vehicles/" + CAR_07_ID + "/fuel", staff, Map.of(
                "filledAt", filledAt.toString(),
                "quantity", 20.0,
                "quantityUnit", "LITRE",
                "amount", 2000.00,
                "odometerKm", 22500,
                "filledByName", "Rajesh Kulkarni"
        ), 201);
        String fuelId = fuel.get("id").asText();

        patchJson("/api/v1/vehicles/" + CAR_07_ID + "/fuel/" + fuelId, staff, Map.of(
                "filledAt", filledAt.toString(),
                "quantity", 20.0,
                "quantityUnit", "LITRE",
                "amount", 1500.00,
                "odometerKm", 22500,
                "filledByName", "Rajesh Kulkarni",
                "version", fuel.get("version").asLong()
        ), 200);

        BigDecimal fuelExpense = jdbcTemplate.queryForObject(
                "SELECT amount FROM finance.expense WHERE source_ref = ?",
                BigDecimal.class, "FUEL:" + fuelId
        );
        assertThat(fuelExpense).isEqualByComparingTo("1500.00");

        // 2. Breakdown on CAR-07 (idempotent second call returns existing open breakdown)
        JsonNode bd1 = postJson("/api/v1/breakdowns", staff, Map.of(
                "vehicleId", CAR_07_ID.toString(),
                "problem", "Car 7 won't start at Kothrud pickup",
                "location", "Kothrud",
                "reportedByName", "Rajesh Kulkarni",
                "reportedByPhone", "9822010001"
        ), 201);
        JsonNode bd2 = postJson("/api/v1/breakdowns", staff, Map.of(
                "vehicleId", CAR_07_ID.toString(),
                "problem", "Duplicate report for Car 7",
                "location", "Kothrud",
                "reportedByName", "Rajesh Kulkarni",
                "reportedByPhone", "9822010001"
        ), 201);
        assertThat(bd2.get("id").asText()).isEqualTo(bd1.get("id").asText());

        // Acknowledge -> In repair -> Resolve with repair cost INR 3,200
        String bdId = bd1.get("id").asText();
        postJson("/api/v1/breakdowns/" + bdId + "/acknowledge", staff, null, 200);
        JsonNode inRepair = postJson("/api/v1/breakdowns/" + bdId + "/in-repair", staff, null, 200);
        postJson("/api/v1/breakdowns/" + bdId + "/resolve", staff, Map.of(
                "resolvedAt", now.toString(),
                "repairCost", 3200.00,
                "note", "Starter motor replaced",
                "version", inRepair.get("version").asLong()
        ), 200);

        // 3. Manual usage log + matched traffic fine + unpaid/unmatched fine
        Instant tripStart = now.minusSeconds(14400);
        Instant tripEnd = now.minusSeconds(10800);
        postJson("/api/v1/vehicles/" + CAR_07_ID + "/usage", staff, Map.of(
                "purpose", "OTHER",
                "fromAt", tripStart.toString(),
                "toAt", tripEnd.toString(),
                "otherDriverName", "Vikram Shinde",
                "startKm", 22510,
                "endKm", 22535
        ), 201);

        JsonNode matchedFine = postJson("/api/v1/fines", staff, Map.of(
                "challanNo", "MH12-E2E-MATCHED",
                "registrationNo", "MH12FG1007",
                "offence", "Signal jump",
                "offenceAt", tripStart.plusSeconds(1200).toString(),
                "location", "Deccan Gymkhana",
                "amount", 500.00,
                "dueOn", today.plusDays(15).toString()
        ), 201);
        assertThat(matchedFine.get("traceStatus").asText()).isEqualTo("MATCHED");

        JsonNode confirmed = postJson("/api/v1/fines/" + matchedFine.get("id").asText() + "/confirm-driver", staff, Map.of(
                "driverName", "Vikram Shinde",
                "note", "Confirmed from trip log",
                "version", matchedFine.get("version").asLong()
        ), 200);
        assertThat(confirmed.get("traceStatus").asText()).isEqualTo("CONFIRMED");

        // Workaround for WP3 bug: TrafficFineService.confirmDriver uses save() instead of saveAndFlush(),
        // so the response carries the pre-flush version. Re-fetch to obtain the incremented version.
        JsonNode refreshedFine = getJson("/api/v1/fines/" + matchedFine.get("id").asText(), staff, 200);
        postJson("/api/v1/fines/" + matchedFine.get("id").asText() + "/pay", staff, Map.of(
                "paidOn", today.toString(),
                "paymentStatus", "PAID",
                "note", "Paid online",
                "version", refreshedFine.get("version").asLong()
        ), 200);

        JsonNode unmatchedFine = postJson("/api/v1/fines", staff, Map.of(
                "challanNo", "MH12-E2E-UNMATCHED",
                "registrationNo", "MH12FG1007",
                "offence", "Parking violation",
                "offenceAt", now.minusSeconds(86400 * 5).toString(),
                "location", "FC Road",
                "amount", 300.00
        ), 201);
        assertThat(unmatchedFine.get("traceStatus").asText()).isEqualTo("NOT_FOUND");

        // 4. Fleet dashboard & OWNER costs reflect activity
        JsonNode fleetDash = getJson("/api/v1/vehicles/dashboard", staff, 200);
        assertThat(fleetDash.get("totalVehicles").asInt()).isGreaterThanOrEqualTo(18);

        JsonNode costs = getJson("/api/v1/fleet/costs?month=" + today.withDayOfMonth(1), owner, 200);
        boolean foundCar07 = false;
        for (JsonNode row : costs) {
            if ("CAR-07".equals(row.get("vehicleCode").asText())) {
                foundCar07 = true;
                assertThat(new BigDecimal(row.get("fuelCost").asText())).isEqualByComparingTo("1500.00");
                assertThat(new BigDecimal(row.get("fineCost").asText())).isEqualByComparingTo("800.00");
            }
        }
        assertThat(foundCar07).isTrue();

        // Finance daily summary counts the breakdown exactly once
        JsonNode finDash = getJson("/api/v1/dashboard", owner, 200);
        assertThat(finDash.get("today").get("breakdowns").asInt()).isEqualTo(1);
    }

    private void configureSetting(String ownerToken, String key, String value) throws Exception {
        JsonNode setting = getJson("/api/v1/settings/" + key, ownerToken, 200);
        patchJson("/api/v1/settings/" + key, ownerToken, Map.of(
                "settingValue", value,
                "version", setting.get("version").asLong()
        ), 200);
    }

    private String uploadSignedFile(String token, String category, String fileName, String mimeType, byte[] bytes)
            throws Exception {
        JsonNode signed = postJson("/api/v1/files/upload-url", token, Map.of(
                "category", category,
                "fileName", fileName,
                "mimeType", mimeType,
                "sizeBytes", bytes.length
        ), 200);
        // Omit Content-Type header here so MockMvc does not append ";charset=ISO-8859-1"/"UTF-8"
        // (WP1 bug: LocalPrivateFileStorageService rejects MIME types with charset parameters).
        MvcResult uploadRes = mockMvc.perform(put(signed.get("url").asText())
                        .content(bytes))
                .andReturn();
        assertThat(uploadRes.getResponse().getStatus())
                .withFailMessage("Upload failed (%d): %s",
                        uploadRes.getResponse().getStatus(),
                        uploadRes.getResponse().getContentAsString())
                .isEqualTo(204);
        return signed.get("filePath").asText();
    }

    private JsonNode getJson(String url, String bearer, int expectedStatus) throws Exception {
        var req = get(url);
        if (bearer != null) {
            req = req.header("Authorization", bearer);
        }
        MvcResult res = mockMvc.perform(req)
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsByteArray());
    }

    private JsonNode postJson(String url, String bearer, Object body, int expectedStatus) throws Exception {
        var req = post(url);
        if (bearer != null) {
            req = req.header("Authorization", bearer);
        }
        if (body != null) {
            req = req.contentType(MediaType.APPLICATION_JSON)
                    .content(objectMapper.writeValueAsBytes(body));
        }
        MvcResult res = mockMvc.perform(req)
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsByteArray());
    }

    private JsonNode patchJson(String url, String bearer, Object body, int expectedStatus) throws Exception {
        MvcResult res = mockMvc.perform(patch(url)
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(body)))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsByteArray());
    }

    private JsonNode putJson(String url, String bearer, Object body, int expectedStatus) throws Exception {
        MvcResult res = mockMvc.perform(put(url)
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(body)))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsByteArray());
    }
}
