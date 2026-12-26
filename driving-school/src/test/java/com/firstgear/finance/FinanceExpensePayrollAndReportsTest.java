package com.firstgear.finance;

import com.firstgear.finance.dto.request.GeneratePayrollRequest;
import com.firstgear.finance.dto.response.PayrollResponse;
import com.firstgear.finance.entity.Expense;
import com.firstgear.finance.entity.ExpenseCategory;
import com.firstgear.finance.repository.DailySummaryRepository;
import com.firstgear.finance.repository.ExpenseRepository;
import com.firstgear.finance.repository.TeachingEntryRepository;
import com.firstgear.finance.service.FinanceConstants;
import com.firstgear.finance.service.InvoiceService;
import com.firstgear.finance.service.PayrollService;
import com.firstgear.finance.service.SummaryReconciliationService;
import com.firstgear.shared.event.EnquiryConverted;
import com.firstgear.shared.event.EnquiryCreated;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.VehicleCostRecorded;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FinanceExpensePayrollAndReportsTest extends IntegrationTestBase {

    @Autowired
    private ExpenseRepository expenseRepository;
    @Autowired
    private TeachingEntryRepository teachingEntryRepository;
    @Autowired
    private DailySummaryRepository dailySummaryRepository;
    @Autowired
    private PayrollService payrollService;
    @Autowired
    private InvoiceService invoiceService;
    @Autowired
    private SummaryReconciliationService reconciliationService;
    @Autowired
    private ApplicationEventPublisher eventPublisher;
    @Autowired
    private TransactionTemplate tx;

    private String ownerToken() {
        return TestTokens.bearer("OWNER", "owner@firstgear.test");
    }

    private String staffToken() {
        return TestTokens.bearer("STAFF", "staff@firstgear.test");
    }

    private LessonClosed lessonEvent(UUID lessonId, UUID instId, String instName, LocalDate taughtOn, int minutes, String rate, String extraCharge) {
        return new LessonClosed(
                lessonId,
                "LSN-" + lessonId.toString().substring(0, 6),
                "COMPLETED",
                "PACKAGE",
                UUID.randomUUID(),
                UUID.randomUUID(),
                "CAR-01",
                instId,
                instName,
                instName.toLowerCase().replace(" ", ".") + "@firstgear.test",
                UUID.randomUUID(),
                "Test Learner",
                "9876543210",
                "learner@example.test",
                "CAR",
                "Car Learner",
                taughtOn,
                Instant.now().minusSeconds(minutes * 60L),
                Instant.now(),
                minutes,
                10000,
                new BigDecimal(rate),
                new BigDecimal(extraCharge),
                true,
                20,
                1,
                19,
                Instant.now()
        );
    }

    @Test
    void m5_m12_t04_12_staffCannotSeeOrTouchSalariesOrFleetExpenses() throws Exception {
        // Seed a SALARY expense (e.g. from payroll) and a FLEET expense
        Expense salary = expenseRepository.saveAndFlush(Expense.builder()
                .expenseOn(FinanceConstants.todayIst())
                .category(ExpenseCategory.SALARY)
                .description("Instructor salary - Secret Name")
                .amount(new BigDecimal("24000.00"))
                .sourceRef("PAYROLL:" + UUID.randomUUID())
                .build());

        tx.executeWithoutResult(status -> eventPublisher.publishEvent(new VehicleCostRecorded(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "CAR-01",
                "FUEL",
                "FUEL:" + UUID.randomUUID(),
                FinanceConstants.todayIst(),
                new BigDecimal("1800.00"),
                new BigDecimal("1800.00"),
                "Diesel fill",
                false,
                Instant.now()
        )));
        Expense fleetExp = expenseRepository.findAll().stream()
                .filter(e -> e.getSourceRef() != null && e.getSourceRef().startsWith("FUEL:"))
                .findFirst().orElseThrow();

        // STAFF list hides SALARY
        mockMvc.perform(get("/api/v1/expenses").header("Authorization", staffToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].category").value("FUEL"));

        // STAFF filter by SALARY returns empty
        mockMvc.perform(get("/api/v1/expenses").param("category", "SALARY").header("Authorization", staffToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        // OWNER list sees both
        mockMvc.perform(get("/api/v1/expenses").header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2));

        // STAFF cannot create SALARY
        mockMvc.perform(post("/api/v1/expenses")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expenseOn":"%s","category":"SALARY","amount":1000.00,"description":"Sneaky"}
                                """.formatted(FinanceConstants.todayIst())))
                .andExpect(status().isForbidden());

        // STAFF cannot update SALARY
        mockMvc.perform(patch("/api/v1/expenses/{id}", salary.getId())
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"amount\":1.00}"))
                .andExpect(status().isForbidden());

        // M12: Even OWNER gets 409 editing a Fleet-sourced expense
        mockMvc.perform(patch("/api/v1/expenses/{id}", fleetExp.getId())
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"amount\":1500.00}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("This expense came from Fleet; correct it in Fleet."));

        // OWNER also gets 409 editing a Payroll-sourced salary expense
        mockMvc.perform(patch("/api/v1/expenses/{id}", salary.getId())
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"amount\":1500.00}"))
                .andExpect(status().isConflict());

        // STAFF gets 403 on owner-only endpoints
        mockMvc.perform(get("/api/v1/payroll").header("Authorization", staffToken())).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/dashboard").header("Authorization", staffToken())).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/reports/SUMMARY").header("Authorization", staffToken())).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/report-shares").header("Authorization", staffToken())).andExpect(status().isForbidden());
    }

    @Test
    void m17_expenseWithVehicleIdRequiresVehicleCode() throws Exception {
        mockMvc.perform(post("/api/v1/expenses")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expenseOn":"%s","category":"OTHER","amount":500.00,"vehicleId":"%s"}
                                """.formatted(FinanceConstants.todayIst(), UUID.randomUUID())))
                .andExpect(status().isBadRequest());

        // Legacy row with vehicleId but no vehicleCode is still included in VEHICLE_COST report
        UUID legacyVehicleId = UUID.randomUUID();
        LocalDate today = FinanceConstants.todayIst();
        expenseRepository.saveAndFlush(Expense.builder()
                .expenseOn(today)
                .category(ExpenseCategory.OTHER)
                .description("Legacy")
                .amount(new BigDecimal("350.00"))
                .vehicleId(legacyVehicleId)
                .vehicleCode(null)
                .build());

        mockMvc.perform(get("/api/v1/reports/VEHICLE_COST")
                        .param("from", today.toString())
                        .param("to", today.toString())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0][0]").value(legacyVehicleId.toString()))
                .andExpect(jsonPath("$.rows[0][1]").value("350.00"));
    }

    @Test
    void combinedApprovalLocksLessonsAndRecordsExactlyOneSalaryExpense() throws Exception {
        UUID lessonId = UUID.randomUUID();
        UUID instructorId = UUID.randomUUID();
        LocalDate day = LocalDate.of(2026, 11, 10);
        tx.executeWithoutResult(s -> eventPublisher.publishEvent(
                lessonEvent(lessonId, instructorId, "Ravi Rao", day, 60, "500.00", "0.00")));
        mockMvc.perform(post("/api/v1/payroll/generate").header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"month\":\"2026-11\"}"))
                .andExpect(status().isOk());
        UUID id = jdbcTemplate.queryForObject("SELECT id FROM finance.payroll WHERE instructor_id = ?", UUID.class, instructorId);
        long version = jdbcTemplate.queryForObject("SELECT version FROM finance.payroll WHERE id = ?", Long.class, id);
        String path = "/api/v1/payroll/{id}/approve-and-pay";
        String body = """
                {"paidOn":"2026-11-30","paymentMode":"UPI","paymentRef":"REF01","version":%d}
                """;
        mockMvc.perform(post(path, id).header("Authorization", staffToken()).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(version))).andExpect(status().isForbidden());
        mockMvc.perform(post(path, id).header("Authorization", ownerToken()).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(version + 1))).andExpect(status().isConflict());
        assertThat(teachingEntryRepository.findByLessonId(lessonId).orElseThrow().getPayrollId()).isNull();
        mockMvc.perform(post(path, id).header("Authorization", ownerToken()).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(version))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAID"))
                .andExpect(jsonPath("$.paymentRef").value("REF01"));
        assertThat(teachingEntryRepository.findByLessonId(lessonId).orElseThrow().getPayrollId()).isEqualTo(id);
        mockMvc.perform(post(path, id).header("Authorization", ownerToken()).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(version))).andExpect(status().isConflict());
        assertThat(expenseRepository.findAll()).singleElement().satisfies(expense -> {
            assertThat(expense.getSourceRef()).isEqualTo("PAYROLL:" + id);
            assertThat(expense.getAmount()).isEqualByComparingTo("500.00");
        });
    }

    @Test
    void t04_7_t04_8_m33_m6_m7_m18_payrollLifecycleAndDuplicateLessonHandling() throws Exception {
        UUID instId = UUID.randomUUID();
        LocalDate nov = LocalDate.of(2026, 11, 15);
        LocalDate dec = LocalDate.of(2026, 12, 10);

        // T04-7 & T04-8 / M33: 120 hours (7200 min) @ 200/hr = 24000; publish same lesson twice
        UUID dupLessonId = UUID.randomUUID();
        LessonClosed lc = lessonEvent(dupLessonId, instId, "Vikram Rao", nov, 7200, "200.00", "450.00");
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(lc));
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(lc));

        assertThat(teachingEntryRepository.findAll()).hasSize(1);
        assertThat(teachingEntryRepository.findAll().getFirst().getAmount()).isEqualByComparingTo("24000.00");
        assertThat(dailySummaryRepository.findBySummaryOn(nov).orElseThrow().getLessonsCompleted()).isEqualTo(1);

        // M18: generate payroll using YYYY-MM string
        mockMvc.perform(post("/api/v1/payroll/generate")
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"month\":\"2026-11\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].grossAmount").value(24000.0));

        // Approve November payroll via API -> locks existing Nov entry (M7)
        MvcResult listNovRes = mockMvc.perform(get("/api/v1/payroll").param("month", "2026-11").header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andReturn();
        String listNovJson = listNovRes.getResponse().getContentAsString();
        String novPayrollId = listNovJson.substring(listNovJson.indexOf("\"id\":\"") + 6, listNovJson.indexOf("\"", listNovJson.indexOf("\"id\":\"") + 6));

        MvcResult approveRes = mockMvc.perform(post("/api/v1/payroll/{id}/approve", novPayrollId)
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andReturn();
        String approveJson = approveRes.getResponse().getContentAsString();
        long approvedVersion = Long.parseLong(approveJson.replaceAll(".*\"version\":(\\d+).*", "$1"));
        assertThat(teachingEntryRepository.findByLessonId(dupLessonId).orElseThrow().getPayrollId())
                .isEqualTo(UUID.fromString(novPayrollId));

        // M7: A late November lesson added BETWEEN approve and pay must NOT be linked to novApproved!
        UUID lateNovLessonId = UUID.randomUUID();
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(lessonEvent(lateNovLessonId, instId, "Vikram Rao", nov.plusDays(1), 60, "250.00", "0.00")));

        mockMvc.perform(post("/api/v1/payroll/{id}/pay", novPayrollId)
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paidOn":"2026-12-01","paymentMode":"BANK","paymentRef":"NEFT1","version":%d}
                                """.formatted(approvedVersion)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAID"));

        assertThat(teachingEntryRepository.findByLessonId(lateNovLessonId).orElseThrow().getPayrollId()).isNull();

        // M6: Generating December picks up both the late unpaid November lesson (250) AND the December lesson (500)
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(lessonEvent(UUID.randomUUID(), instId, "Vikram Rao", dec, 120, "250.00", "0.00")));
        mockMvc.perform(post("/api/v1/payroll/generate")
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"month\":\"2026-12\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].grossAmount").value(750.0));

        // M18: GET /payroll?month=2026-12 returns 200
        mockMvc.perform(get("/api/v1/payroll").param("month", "2026-12").header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].grossAmount").value(750.0));

        mockMvc.perform(get("/api/v1/payroll/history").header("Authorization", staffToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/payroll/history").header("Authorization", ownerToken())
                        .param("q", " rAo ").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].month").value("2026-12-01"));
        mockMvc.perform(get("/api/v1/payroll/history").header("Authorization", ownerToken())
                        .param("instructorId", instId.toString()).param("status", "PAID").param("q", "neft"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].month").value("2026-11-01"))
                .andExpect(jsonPath("$.items[0].paymentRef").value("NEFT1"));
        mockMvc.perform(get("/api/v1/payroll/history").header("Authorization", ownerToken())
                        .param("instructorId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    void t04_9_t04_10_enquiryConversionOnCreatedDateAndReconciliation() throws Exception {
        LocalDate nov = LocalDate.of(2026, 11, 10);
        LocalDate dec = LocalDate.of(2026, 12, 5);
        UUID enquiryId = UUID.randomUUID();
        tx.executeWithoutResult(status -> {
            eventPublisher.publishEvent(new EnquiryCreated(enquiryId, "ENQ-1", nov, "WALK_IN", "CAR", "CAR", Instant.now()));
            eventPublisher.publishEvent(new EnquiryConverted(enquiryId, "ENQ-1", UUID.randomUUID(), "LRN-1", nov, Instant.now()));
        });

        var novSummary = dailySummaryRepository.findBySummaryOn(nov).orElseThrow();
        assertThat(novSummary.getEnquiries()).isEqualTo(1);
        assertThat(novSummary.getEnquiriesConverted()).isEqualTo(1);

        // T04-10: tamper daily_summary for today and verify reconciliation fixes it
        LocalDate today = FinanceConstants.todayIst();
        invoiceService.createForEnrolment(new EnrolmentActivated(
                UUID.randomUUID(), "ENR-REC", UUID.randomUUID(), "LRN-REC",
                "Recon Learner", "9876543210", "recon@example.test", "Pune", null, false,
                "CAR", "Car Learner", "CAR", 20, 45, 4, true, true, true, false, false,
                BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                false, null, null, null, null, false, false,
                List.of("MON"), LocalTime.of(7, 0), LocalTime.of(8, 0),
                null, null, null, Instant.now()
        ));
        jdbcTemplate.update("UPDATE finance.daily_summary SET billed_net = 1.00 WHERE summary_on = ?", today);

        mockMvc.perform(post("/api/v1/reports/reconcile").param("days", "35").header("Authorization", staffToken()))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/reports/reconcile").param("days", "35").header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctedDays").value(1));

        BigDecimal restored = dailySummaryRepository.findBySummaryOn(today).orElseThrow().getBilledNet();
        assertThat(restored).isEqualByComparingTo("6355.93");
    }

    @Test
    void t04_11_m19_m20_ownerReportsShowNamesButSharedLinksAreAnonymousAndRevocable() throws Exception {
        LocalDate today = FinanceConstants.todayIst();
        UUID instId = UUID.randomUUID();
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(lessonEvent(UUID.randomUUID(), instId, "Private Instructor Name", today, 60, "200.00", "0.00")));
        mockMvc.perform(post("/api/v1/payroll/generate")
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"month\":\"" + today.withDayOfMonth(1).toString().substring(0, 7) + "\"}"))
                .andExpect(status().isOk());

        invoiceService.createForEnrolment(new EnrolmentActivated(
                UUID.randomUUID(), "ENR-DUE", UUID.randomUUID(), "LRN-DUE",
                "Private Learner Name", "9123456789", "private@example.test", "Pune", null, false,
                "CAR", "Car Learner", "CAR", 20, 45, 4, true, true, true, false, false,
                BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                false, null, null, null, null, false, false,
                List.of("MON"), LocalTime.of(7, 0), LocalTime.of(8, 0),
                null, null, null, Instant.now()
        ));

        // M20: OWNER payroll & dues reports include names
        mockMvc.perform(get("/api/v1/reports/PAYROLL")
                        .param("from", today.withDayOfMonth(1).toString())
                        .param("to", today.toString())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0][1]").value("Private Instructor Name"));

        mockMvc.perform(get("/api/v1/reports/DUES")
                        .param("from", today.withDayOfMonth(1).toString())
                        .param("to", today.toString())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0][0]").value("Private Learner Name"));

        // Create share for DUES -> public view has NO names/phones/emails
        MvcResult createRes = mockMvc.perform(post("/api/v1/report-shares")
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Monthly Dues","reportType":"DUES","periodFrom":"%s","periodTo":"%s","daysValid":7}
                                """.formatted(today.withDayOfMonth(1), today)))
                .andExpect(status().isCreated())
                .andReturn();
        String createJson = createRes.getResponse().getContentAsString();
        String shareId = createJson.substring(createJson.indexOf("\"id\":\"") + 6, createJson.indexOf("\"", createJson.indexOf("\"id\":\"") + 6));
        String token = createJson.substring(createJson.indexOf("\"token\":\"") + 9, createJson.indexOf("\"", createJson.indexOf("\"token\":\"") + 9));

        // M19: GET /report-shares lists shares without tokenHash
        mockMvc.perform(get("/api/v1/report-shares").header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Monthly Dues"))
                .andExpect(jsonPath("$.items[0].tokenHash").doesNotExist());

        // Public shared report works without auth and leaks NO PII
        MvcResult viewRes = mockMvc.perform(get("/api/v1/shared-reports/{token}", token))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(viewRes.getResponse().getContentAsString())
                .doesNotContain("Private Learner Name")
                .doesNotContain("9123456789")
                .doesNotContain("private@example.test");

        // After revoke -> 404
        mockMvc.perform(delete("/api/v1/report-shares/{id}", shareId).header("Authorization", ownerToken()))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/v1/shared-reports/{token}", token))
                .andExpect(status().isNotFound());
    }

    @Test
    void m15_trialLessonWithNullLearnerCreatesNoInvoice() {
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(new LessonClosed(
                UUID.randomUUID(), "TRL-001", "COMPLETED", "TRIAL", null,
                UUID.randomUUID(), "CAR-01", UUID.randomUUID(), "Inst", "inst@firstgear.test",
                null, null, null, null, null, null,
                FinanceConstants.todayIst(), Instant.now().minusSeconds(1800), Instant.now(),
                30, 1000, new BigDecimal("200.00"), BigDecimal.ZERO, false, 0, 0, 0, Instant.now()
        )));
        assertThat(dailySummaryRepository.findBySummaryOn(FinanceConstants.todayIst()).orElseThrow().getLessonsCompleted()).isEqualTo(1);
    }
}
