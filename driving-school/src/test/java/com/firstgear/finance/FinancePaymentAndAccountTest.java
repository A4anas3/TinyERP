package com.firstgear.finance;

import com.firstgear.finance.dto.request.RecordPaymentRequest;
import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.entity.PaymentMode;
import com.firstgear.finance.repository.LearnerAccountRepository;
import com.firstgear.finance.service.DueReminderService;
import com.firstgear.finance.service.FinanceConstants;
import com.firstgear.finance.service.InvoiceService;
import com.firstgear.finance.service.LearnerAccountService;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FinancePaymentAndAccountTest extends IntegrationTestBase {

    @Autowired
    private InvoiceService invoiceService;
    @Autowired
    private LearnerAccountService learnerAccountService;
    @Autowired
    private LearnerAccountRepository learnerAccountRepository;
    @Autowired
    private DueReminderService dueReminderService;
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

    private String learnerToken(String email) {
        return TestTokens.bearer("LEARNER", email);
    }

    private String parentToken(String email) {
        return TestTokens.bearer("PARENT", email);
    }

    private InvoiceDetailResponse enrolLearner(UUID learnerId, String name, String email, String parentEmail, String price, String licenceFee) {
        return invoiceService.createForEnrolment(new EnrolmentActivated(
                UUID.randomUUID(), "ENR-" + UUID.randomUUID().toString().substring(0, 6),
                learnerId, "LRN-" + UUID.randomUUID().toString().substring(0, 6),
                name, "9876543210", email, "Pune", parentEmail, parentEmail != null,
                "CAR_LIC", "Car + Licence", "CAR", 20, 45, 4, true, true, true, true, true,
                new BigDecimal(licenceFee), new BigDecimal("450.00"),
                new BigDecimal(price), BigDecimal.ZERO, new BigDecimal(price),
                false, null, null, null, null, false, false,
                List.of("MON"), LocalTime.of(7, 0), LocalTime.of(8, 0),
                null, null, null, Instant.now()
        ));
    }

    @Test
    void t04_1_m13_courseMinusPaymentsPlusTwoExtraLessonsEquals3400() throws Exception {
        UUID learnerId = UUID.randomUUID();
        InvoiceDetailResponse inv = enrolLearner(learnerId, "Rohan", "rohan@example.test", null, "10500.00", "3000.00");

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":5000.00,"mode":"CASH","requestKey":"pay-1"}
                                """.formatted(inv.id())))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":3000.00,"mode":"UPI","referenceNo":"UTR123","requestKey":"pay-2"}
                                """.formatted(inv.id())))
                .andExpect(status().isCreated());

        UUID instId = UUID.randomUUID();
        for (int i = 1; i <= 2; i++) {
            int idx = i;
            tx.executeWithoutResult(status -> eventPublisher.publishEvent(new LessonClosed(
                    UUID.randomUUID(), "LSN-E" + idx, "COMPLETED", "EXTRA", null,
                    UUID.randomUUID(), "CAR-01", instId, "Sunil", "sunil@example.test",
                    learnerId, "Rohan", "9876543210", "rohan@example.test",
                    "CAR_LIC", "Car + Licence", FinanceConstants.todayIst(),
                    Instant.now().minusSeconds(2700), Instant.now(), 45, 12000,
                    new BigDecimal("200.00"), new BigDecimal("450.00"), false, 20, 20, 0, Instant.now()
            )));
        }

        var account = learnerAccountRepository.findByLearnerId(learnerId).orElseThrow();
        assertThat(account.getTotalBilled()).isEqualByComparingTo("11400.00");
        assertThat(account.getTotalPaid()).isEqualByComparingTo("8000.00");
        assertThat(account.getTotalDue()).isEqualByComparingTo("3400.00");
    }

    @Test
    void t04_5_m21_sixConcurrentIdenticalPaymentsReturnSameReceipt() throws Exception {
        UUID learnerId = UUID.randomUUID();
        InvoiceDetailResponse inv = enrolLearner(learnerId, "SameKey", "samekey@example.test", null, "7500.00", "0.00");
        String body = """
                {"invoiceId":"%s","amount":2000.00,"mode":"CASH","requestKey":"dup-concurrent-1"}
                """.formatted(inv.id());

        Set<String> ids = ConcurrentHashMap.newKeySet();
        AtomicInteger okCount = new AtomicInteger();
        try (ExecutorService pool = Executors.newFixedThreadPool(6)) {
            List<Callable<Void>> tasks = new ArrayList<>();
            for (int i = 0; i < 6; i++) {
                tasks.add(() -> {
                    MvcResult res = mockMvc.perform(post("/api/v1/payments")
                                    .header("Authorization", staffToken())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(body))
                            .andReturn();
                    if (res.getResponse().getStatus() == 201) {
                        okCount.incrementAndGet();
                        String json = res.getResponse().getContentAsString();
                        int start = json.indexOf("\"id\":\"") + 6;
                        int end = json.indexOf("\"", start);
                        ids.add(json.substring(start, end));
                    }
                    return null;
                });
            }
            for (Future<Void> f : pool.invokeAll(tasks)) {
                f.get();
            }
        }
        assertThat(okCount.get()).isEqualTo(6);
        assertThat(ids).hasSize(1);
    }

    @Test
    void m25_reusingRequestKeyForDifferentBillOrAmountReturns409() throws Exception {
        InvoiceDetailResponse inv1 = enrolLearner(UUID.randomUUID(), "L1", "l1@example.test", null, "7500.00", "0.00");
        InvoiceDetailResponse inv2 = enrolLearner(UUID.randomUUID(), "L2", "l2@example.test", null, "7500.00", "0.00");

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":1000.00,"mode":"CASH","requestKey":"reuse-key"}
                                """.formatted(inv1.id())))
                .andExpect(status().isCreated());

        // Different invoice with same key -> 409
        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":1000.00,"mode":"CASH","requestKey":"reuse-key"}
                                """.formatted(inv2.id())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_KEY_CONFLICT"));

        // Different amount on same invoice with same key -> 409
        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":2000.00,"mode":"CASH","requestKey":"reuse-key"}
                                """.formatted(inv1.id())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_KEY_CONFLICT"));
    }

    @Test
    void t04_6_twoConcurrentPaymentsCannotExceedDue() throws Exception {
        InvoiceDetailResponse inv = enrolLearner(UUID.randomUUID(), "Race", "race@example.test", null, "5000.00", "0.00");
        AtomicInteger created = new AtomicInteger();
        AtomicInteger conflict = new AtomicInteger();
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Callable<Void>> tasks = List.of(
                    () -> {
                        int s = mockMvc.perform(post("/api/v1/payments")
                                        .header("Authorization", staffToken())
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("""
                                                {"invoiceId":"%s","amount":4000.00,"mode":"CASH","requestKey":"race-1"}
                                                """.formatted(inv.id())))
                                .andReturn().getResponse().getStatus();
                        if (s == 201) created.incrementAndGet();
                        else if (s == 409) conflict.incrementAndGet();
                        return null;
                    },
                    () -> {
                        int s = mockMvc.perform(post("/api/v1/payments")
                                        .header("Authorization", staffToken())
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("""
                                                {"invoiceId":"%s","amount":4000.00,"mode":"CASH","requestKey":"race-2"}
                                                """.formatted(inv.id())))
                                .andReturn().getResponse().getStatus();
                        if (s == 201) created.incrementAndGet();
                        else if (s == 409) conflict.incrementAndGet();
                        return null;
                    }
            );
            for (Future<Void> f : pool.invokeAll(tasks)) {
                f.get();
            }
        }
        assertThat(created.get()).isEqualTo(1);
        assertThat(conflict.get()).isEqualTo(1);
    }

    @Test
    void m26_paidAtRejectsFutureAndLimitsStaffBackdateToSevenDays() throws Exception {
        InvoiceDetailResponse inv = enrolLearner(UUID.randomUUID(), "Dates", "dates@example.test", null, "10000.00", "0.00");
        OffsetDateTime future = OffsetDateTime.now(ZoneOffset.UTC).plusDays(2);
        OffsetDateTime tenDaysAgo = OffsetDateTime.now(ZoneOffset.UTC).minusDays(10);
        OffsetDateTime threeDaysAgo = OffsetDateTime.now(ZoneOffset.UTC).minusDays(3);

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":500.00,"mode":"CASH","paidAt":"%s","requestKey":"dt-future"}
                                """.formatted(inv.id(), future)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":500.00,"mode":"CASH","paidAt":"%s","requestKey":"dt-old-staff"}
                                """.formatted(inv.id(), tenDaysAgo)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":500.00,"mode":"CASH","paidAt":"%s","requestKey":"dt-ok-staff"}
                                """.formatted(inv.id(), threeDaysAgo)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":500.00,"mode":"CASH","paidAt":"%s","requestKey":"dt-old-owner"}
                                """.formatted(inv.id(), tenDaysAgo)))
                .andExpect(status().isCreated());
    }

    @Test
    void m24_m11_m9_m29_settleCancelledLearnerIssuesCreditNoteClearsDueAndStopsReminders() throws Exception {
        UUID learnerId = UUID.randomUUID();
        InvoiceDetailResponse inv = enrolLearner(learnerId, "Dropout", "drop@example.test", null, "10500.00", "3000.00");

        // Pay 5000, then refund 4100 (kept 900)
        MvcResult payRes = mockMvc.perform(post("/api/v1/payments")
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invoiceId":"%s","amount":5000.00,"mode":"CASH","requestKey":"settle-pay"}
                                """.formatted(inv.id())))
                .andExpect(status().isCreated())
                .andReturn();
        String payJson = payRes.getResponse().getContentAsString();
        String paymentId = payJson.substring(payJson.indexOf("\"id\":\"") + 6, payJson.indexOf("\"", payJson.indexOf("\"id\":\"") + 6));

        mockMvc.perform(post("/api/v1/payments/{id}/refund", paymentId)
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount":4100.00,"reason":"Left after 2 lessons","requestKey":"settle-ref"}
                                """))
                .andExpect(status().isCreated());

        // Cancel enrolment -> marks needs_settlement = true
        eventPublisher.publishEvent(new EnrolmentCancelled(
                inv.enrolmentId(), "ENR-DROP", learnerId, "Dropout", "CAR_LIC", "Relocated", Instant.now()
        ));

        // While needs_settlement = true, NO due reminder should be queued even for overdue instalment
        LocalDate tenDaysAgo = FinanceConstants.todayIst().minusDays(10);
        jdbcTemplate.update("UPDATE finance.instalment SET due_on = ? WHERE learner_id = ?", tenDaysAgo, learnerId);
        assertThat(dueReminderService.sendDailyDueReminders(FinanceConstants.todayIst())).isZero();

        // STAFF cannot settle
        mockMvc.perform(post("/api/v1/accounts/{id}/settle", learnerId)
                        .header("Authorization", staffToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keepAmount\":900.00,\"reason\":\"Left\"}"))
                .andExpect(status().isForbidden());

        // Excess paid -> 409 REFUND_REQUIRED
        mockMvc.perform(post("/api/v1/accounts/{id}/settle", learnerId)
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keepAmount\":500.00,\"reason\":\"Too low\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REFUND_REQUIRED"));

        // Valid settle keeps 900, credits 9600, clears due and needs_settlement
        mockMvc.perform(post("/api/v1/accounts/{id}/settle", learnerId)
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keepAmount\":900.00,\"reason\":\"Settled after 2 lessons\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keptAmount").value(900.0))
                .andExpect(jsonPath("$.totalCredited").value(9600.0))
                .andExpect(jsonPath("$.totalDue").value(0.0))
                .andExpect(jsonPath("$.needsSettlement").value(false))
                .andExpect(jsonPath("$.creditNotes.length()").value(1));

        Integer openInstCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM finance.instalment WHERE learner_id = ? AND status IN ('PENDING','PART_PAID')",
                Integer.class, learnerId
        );
        assertThat(openInstCount).isZero();
        assertThat(dueReminderService.sendDailyDueReminders(FinanceConstants.todayIst())).isZero();
    }

    @Test
    void m8_m9_overdueRecalculationAndMissedDayCatchUpReminders() {
        UUID learnerId = UUID.randomUUID();
        enrolLearner(learnerId, "LatePayer", "late@example.test", null, "7500.00", "0.00");

        LocalDate today = FinanceConstants.todayIst();
        jdbcTemplate.update(
                "UPDATE finance.instalment SET due_on = ? WHERE learner_id = ? AND instalment_no = 1",
                today.minusDays(9), learnerId
        );
        jdbcTemplate.update("UPDATE finance.learner_account SET overdue_amount = 0 WHERE learner_id = ?", learnerId);

        int updated = learnerAccountService.recalculateOverdueAmounts(today);
        assertThat(updated).isEqualTo(1);

        var account = learnerAccountRepository.findByLearnerId(learnerId).orElseThrow();
        assertThat(account.getOverdueAmount()).isEqualByComparingTo("3750.00");

        // M9: day 9 overdue (missed day 7) still catches up with OVERDUE_W1; second run sends 0
        assertThat(dueReminderService.sendDailyDueReminders(today)).isEqualTo(1);
        assertThat(dueReminderService.sendDailyDueReminders(today)).isZero();
    }

    @Test
    void m23_removedLearnerAndParentEmailsRevokeAccessAndUniqueIndexApplies() throws Exception {
        UUID learnerId = UUID.randomUUID();
        enrolLearner(learnerId, "EmailSwap", "old.learner@example.test", "old.parent@example.test", "7500.00", "0.00");

        // Old emails work initially
        mockMvc.perform(get("/api/v1/me/account").header("Authorization", learnerToken("old.learner@example.test")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/me/children/{id}/account", learnerId)
                        .header("Authorization", parentToken("old.parent@example.test")))
                .andExpect(status().isOk());

        // Clear both emails
        eventPublisher.publishEvent(new LearnerContactChanged(
                learnerId, "EmailSwap", "9999999999", "", "Pune",
                null, null, "", false, false, null, null, null, null, false, Instant.now()
        ));

        // Old emails immediately lose access
        mockMvc.perform(get("/api/v1/me/account").header("Authorization", learnerToken("old.learner@example.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/me/children/{id}/account", learnerId)
                        .header("Authorization", parentToken("old.parent@example.test")))
                .andExpect(status().isForbidden());

        // Unique lower(learner_email) index enforces uniqueness
        UUID l1 = UUID.randomUUID();
        UUID l2 = UUID.randomUUID();
        enrolLearner(l1, "UniqueOne", "dup@example.test", null, "7500.00", "0.00");
        assertThatThrownBy(() -> enrolLearner(l2, "UniqueTwo", "DUP@example.test", null, "7500.00", "0.00"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
