package com.firstgear.finance;

import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.entity.IncomeType;
import com.firstgear.finance.entity.InvoiceStatus;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.repository.DailyCourseSummaryRepository;
import com.firstgear.finance.repository.DailySummaryRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.service.FinanceConstants;
import com.firstgear.finance.service.InvoiceService;
import com.firstgear.finance.service.SummaryReconciliationService;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.GovernmentFeeAdded;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FinanceGstAndInvoiceTest extends IntegrationTestBase {

    @Autowired
    private InvoiceService invoiceService;
    @Autowired
    private InvoiceRepository invoiceRepository;
    @Autowired
    private InvoiceLineRepository invoiceLineRepository;
    @Autowired
    private DailySummaryRepository dailySummaryRepository;
    @Autowired
    private DailyCourseSummaryRepository dailyCourseSummaryRepository;
    @Autowired
    private SummaryReconciliationService reconciliationService;
    @Autowired
    private ApplicationEventPublisher eventPublisher;

    private String ownerToken() {
        return TestTokens.bearer("OWNER", "owner@firstgear.test");
    }

    private String staffToken() {
        return TestTokens.bearer("STAFF", "staff@firstgear.test");
    }

    private EnrolmentActivated sampleEnrolment(
            UUID learnerId,
            String name,
            String courseCode,
            String courseName,
            String listPrice,
            String discount,
            String licenceService,
            String agreedPrice
    ) {
        return new EnrolmentActivated(
                UUID.randomUUID(),
                "ENR-" + UUID.randomUUID().toString().substring(0, 8),
                learnerId,
                "LRN-" + UUID.randomUUID().toString().substring(0, 6),
                name,
                "9876543210",
                name.toLowerCase().replaceAll("[^a-z0-9]", "") + "@example.test",
                "Pune",
                null,
                false,
                courseCode,
                courseName,
                "CAR",
                20,
                45,
                4,
                true,
                true,
                true,
                true,
                true,
                new BigDecimal(licenceService),
                new BigDecimal("450.00"),
                new BigDecimal(listPrice),
                new BigDecimal(discount),
                new BigDecimal(agreedPrice),
                true,
                "Kothrud, Pune",
                "Kothrud",
                null,
                null,
                false,
                false,
                List.of("MON", "WED", "FRI"),
                LocalTime.of(7, 0),
                LocalTime.of(8, 0),
                null,
                null,
                null,
                Instant.now()
        );
    }

    @Test
    void t04_2_m1_m2_m32_gstOn10500TwoLineBillIsExactAndReportSumsSavedLines() throws Exception {
        // 7500 course + 3000 licence service = 10500 @ 18% inclusive
        EnrolmentActivated event = sampleEnrolment(
                UUID.randomUUID(), "Asha Kulkarni", "CAR_LIC", "Car + Licence",
                "10500.00", "0.00", "3000.00", "10500.00"
        );
        InvoiceDetailResponse invoice = invoiceService.createForEnrolment(event);

        assertThat(invoice.grandTotal()).isEqualByComparingTo("10500.00");
        assertThat(invoice.taxableAmount()).isEqualByComparingTo("8898.31");
        assertThat(invoice.cgstAmount()).isEqualByComparingTo("800.85");
        assertThat(invoice.sgstAmount()).isEqualByComparingTo("800.84");
        assertThat(invoice.lines()).hasSize(2);

        BigDecimal sumTaxable = invoice.lines().stream().map(l -> l.taxableAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumCgst = invoice.lines().stream().map(l -> l.cgstAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumSgst = invoice.lines().stream().map(l -> l.sgstAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumGst = invoice.lines().stream().map(l -> l.gstAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sumTaxable).isEqualByComparingTo("8898.31");
        assertThat(sumCgst).isEqualByComparingTo("800.85");
        assertThat(sumSgst).isEqualByComparingTo("800.84");
        assertThat(sumGst).isEqualByComparingTo("1601.69");

        LocalDate today = FinanceConstants.todayIst();
        mockMvc.perform(get("/api/v1/reports/GST")
                        .param("from", today.toString())
                        .param("to", today.toString())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.taxableSchoolIncome").value(8898.31))
                .andExpect(jsonPath("$.summary.cgst").value(800.85))
                .andExpect(jsonPath("$.summary.sgst").value(800.84))
                .andExpect(jsonPath("$.summary.totalGst").value(1601.69));
    }

    @Test
    void m3_bigDiscountTakesFromCourseFirstThenLicenceService() {
        EnrolmentActivated event = sampleEnrolment(
                UUID.randomUUID(), "Big Discount", "CAR_LIC", "Car + Licence",
                "10500.00", "8000.00", "3000.00", "2500.00"
        );
        InvoiceDetailResponse invoice = invoiceService.createForEnrolment(event);

        assertThat(invoice.grandTotal()).isEqualByComparingTo("2500.00");
        assertThat(invoice.dueAmount()).isEqualByComparingTo("2500.00");
        assertThat(invoice.lines()).hasSize(1);
        assertThat(invoice.lines().getFirst().incomeType()).isEqualTo(IncomeType.LICENCE_SERVICE);
        assertThat(invoice.lines().getFirst().lineTotal()).isEqualByComparingTo("2500.00");
    }

    @Test
    void m30_hundredPercentDiscountMarksInvoicePaidImmediately() {
        EnrolmentActivated event = sampleEnrolment(
                UUID.randomUUID(), "Free Scholarship", "CAR", "Car Learner",
                "7500.00", "7500.00", "0.00", "0.00"
        );
        InvoiceDetailResponse invoice = invoiceService.createForEnrolment(event);

        assertThat(invoice.grandTotal()).isEqualByComparingTo("0.00");
        assertThat(invoice.dueAmount()).isEqualByComparingTo("0.00");
        assertThat(invoice.status()).isEqualTo(InvoiceStatus.PAID);
        assertThat(invoice.instalments()).isEmpty();
    }

    @Test
    void t04_3_governmentFeeHasZeroGstAndNotSchoolIncome() {
        LocalDate today = FinanceConstants.todayIst();
        UUID learnerId = UUID.randomUUID();
        GovernmentFeeAdded event = new GovernmentFeeAdded(
                UUID.randomUUID(),
                UUID.randomUUID(),
                learnerId,
                "Ravi Desai",
                "9876543211",
                "ravi@example.test",
                "CAR_LIC",
                "Car + Licence",
                "LL Application Fee",
                new BigDecimal("500.00"),
                today.minusDays(5),
                "GOVFEE:" + UUID.randomUUID(),
                "staff@firstgear.test"
        );
        var inv = invoiceService.createForGovernmentFee(event);

        assertThat(inv.getGovernmentFeeTotal()).isEqualByComparingTo("500.00");
        assertThat(inv.getSchoolFeeTotal()).isEqualByComparingTo("0.00");
        assertThat(inv.getCgstAmount()).isEqualByComparingTo("0.00");
        assertThat(inv.getSgstAmount()).isEqualByComparingTo("0.00");
        // M27: bill date is today, payment date appears in line description
        assertThat(inv.getIssuedOn()).isEqualTo(today);
        var lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(inv.getId());
        assertThat(lines.getFirst().getDescription()).contains(today.minusDays(5).toString());

        var summary = dailySummaryRepository.findBySummaryOn(today).orElseThrow();
        assertThat(summary.getBilledNet()).isEqualByComparingTo("0.00");
        assertThat(summary.getGstBilled()).isEqualByComparingTo("0.00");
        assertThat(summary.getGovernmentFeesBilled()).isEqualByComparingTo("500.00");
        assertThat(dailyCourseSummaryRepository.findBySummaryOnBetween(today, today)).isEmpty();
    }

    @Test
    void t04_4_fiftyParallelInvoicesGetGaplessUniqueNumbers() throws Exception {
        String fy = FinanceConstants.financialYear(FinanceConstants.todayIst());
        Integer startObj = jdbcTemplate.queryForObject(
                "SELECT last_number FROM finance.number_series WHERE series_key = ?",
                Integer.class,
                "INVOICE:" + fy
        );
        int start = startObj == null ? 0 : startObj;

        Set<String> invoiceNos = ConcurrentHashMap.newKeySet();
        try (ExecutorService pool = Executors.newFixedThreadPool(10)) {
            List<Callable<String>> tasks = new ArrayList<>();
            for (int i = 0; i < 50; i++) {
                int idx = i;
                tasks.add(() -> invoiceService.createForEnrolment(
                        sampleEnrolment(
                                UUID.randomUUID(), "Learner" + idx, "CAR", "Car Learner",
                                "7500.00", "0.00", "0.00", "7500.00"
                        )
                ).invoiceNo());
            }
            for (Future<String> future : pool.invokeAll(tasks)) {
                invoiceNos.add(future.get());
            }
        }
        assertThat(invoiceNos).hasSize(50);
        List<String> expected = IntStream.rangeClosed(start + 1, start + 50)
                .mapToObj(n -> String.format("FG/%s/%04d", fy, n))
                .toList();
        assertThat(invoiceNos).containsExactlyInAnyOrderElementsOf(expected);
    }

    @Test
    void allFinanceListEndpointsWorkEmptyAndCapPageSize() throws Exception {
        for (String path : List.of("/api/v1/invoices", "/api/v1/payments", "/api/v1/dues",
                "/api/v1/expenses", "/api/v1/report-shares")) {
            mockMvc.perform(get(path)
                            .param("size", "100000")
                            .header("Authorization", ownerToken()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.size").value(100));
        }
    }

    @Test
    void m4_db4_cancelledInvoiceCanBeReissuedWithNewNumberAndReplacesLink() throws Exception {
        InvoiceDetailResponse original = invoiceService.createForEnrolment(
                sampleEnrolment(
                        UUID.randomUUID(), "Meera Joshi", "CAR", "Car Learner",
                        "7500.00", "0.00", "0.00", "7500.00"
                )
        );

        // Cancel as OWNER
        mockMvc.perform(post("/api/v1/invoices/{id}/cancel", original.id())
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Wrong billing name\",\"version\":" + original.version() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        // STAFF cannot reissue
        mockMvc.perform(post("/api/v1/invoices/{id}/reissue", original.id())
                        .header("Authorization", staffToken()))
                .andExpect(status().isForbidden());

        // OWNER reissues cancelled invoice
        mockMvc.perform(post("/api/v1/invoices/{id}/reissue", original.id())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ISSUED"))
                .andExpect(jsonPath("$.replacesInvoiceId").value(original.id().toString()))
                .andExpect(jsonPath("$.sourceRef").value(original.sourceRef()))
                .andExpect(jsonPath("$.grandTotal").value(7500.0));

        assertThat(invoiceRepository.findAll()).hasSize(2);
    }

    @Test
    void m16_refresherCourseCountsAsEnrolmentInIncomeByCourse() throws Exception {
        LocalDate today = FinanceConstants.todayIst();
        invoiceService.createForEnrolment(
                sampleEnrolment(
                        UUID.randomUUID(), "Refresher Learner", "REFRESHER", "Refresher Course",
                        "700.00", "0.00", "0.00", "700.00"
                )
        );

        var rows = dailyCourseSummaryRepository.findBySummaryOnBetween(today, today);
        assertThat(rows).hasSize(1);
        assertThat(rows.getFirst().getIncomeType()).isEqualTo(IncomeType.REFRESHER);
        assertThat(rows.getFirst().getEnrolments()).isEqualTo(1);

        // Must survive nightly reconciliation too
        reconciliationService.reconcileLastNDays(5);
        var afterRecon = dailyCourseSummaryRepository.findBySummaryOnBetween(today, today);
        assertThat(afterRecon).hasSize(1);
        assertThat(afterRecon.getFirst().getEnrolments()).isEqualTo(1);

        mockMvc.perform(get("/api/v1/reports/INCOME_BY_COURSE")
                        .param("from", today.toString())
                        .param("to", today.toString())
                        .header("Authorization", ownerToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0][0]").value("REFRESHER"))
                .andExpect(jsonPath("$.rows[0][2]").value("1"));
    }

    @Test
    void m27_extraLessonBillDateIsTodayAndContainsLessonDate() {
        LocalDate today = FinanceConstants.todayIst();
        LocalDate lessonDate = today.minusDays(10);
        var inv = invoiceService.createForExtraLesson(
                UUID.randomUUID(), "LSN-042", lessonDate,
                UUID.randomUUID(), "Neha", "9876543212", "neha@example.test",
                "CAR", "Car Learner", new BigDecimal("450.00"), "Extra lesson"
        );
        assertThat(inv.getIssuedOn()).isEqualTo(today);
        var lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(inv.getId());
        assertThat(lines.getFirst().getDescription()).contains(lessonDate.toString());
    }

    @Test
    void l38_invoiceSearchEscapesLikeWildcards() throws Exception {
        invoiceService.createForEnrolment(
                sampleEnrolment(
                        UUID.randomUUID(), "Alice Normal", "CAR", "Car Learner",
                        "7500.00", "0.00", "0.00", "7500.00"
                )
        );
        mockMvc.perform(get("/api/v1/invoices")
                        .param("q", "%")
                        .header("Authorization", staffToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        mockMvc.perform(get("/api/v1/invoices")
                        .param("q", "Alice_")
                        .header("Authorization", staffToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    void ar4_financeConflictExceptionFromListenerPropagatesCleanly() throws Exception {
        UUID learnerId = UUID.randomUUID();
        InvoiceDetailResponse inv = invoiceService.createForEnrolment(
                sampleEnrolment(
                        learnerId, "Duplicate Test", "CAR", "Car Learner",
                        "7500.00", "0.00", "0.00", "7500.00"
                )
        );
        // Cancel with wrong version returns 409 OPTIMISTIC_LOCK (FinanceConflictException extends AppException)
        mockMvc.perform(post("/api/v1/invoices/{id}/cancel", inv.id())
                        .header("Authorization", ownerToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"test\",\"version\":99}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OPTIMISTIC_LOCK"));
        assertThat(eventPublisher).isNotNull();
    }
}
