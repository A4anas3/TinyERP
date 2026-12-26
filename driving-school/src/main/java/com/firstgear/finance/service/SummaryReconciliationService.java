package com.firstgear.finance.service;

import com.firstgear.finance.entity.DailySummary;
import com.firstgear.finance.repository.CreditNoteRepository;
import com.firstgear.finance.repository.DailyCourseSummaryRepository;
import com.firstgear.finance.repository.DailySummaryRepository;
import com.firstgear.finance.repository.ExpenseRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Nightly reconciliation job: recalculates the last 35 days of money figures in
 * finance.daily_summary and finance.daily_course_summary from finance's own source tables,
 * correcting any drift and logging every discrepancy.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SummaryReconciliationService {

    private final DailySummaryRepository dailySummaryRepository;
    private final DailyCourseSummaryRepository dailyCourseSummaryRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceLineRepository invoiceLineRepository;
    private final CreditNoteRepository creditNoteRepository;
    private final PaymentRepository paymentRepository;
    private final ExpenseRepository expenseRepository;

    @Transactional
    public int reconcileLastNDays(int days) {
        LocalDate toDate = FinanceConstants.todayIst();
        LocalDate fromDate = toDate.minusDays(Math.max(1, days) - 1L);

        Map<LocalDate, InvoiceRepository.DailyInvoiceAggregate> invoicesByDate = new HashMap<>();
        for (var row : invoiceRepository.aggregateDailyInvoices(fromDate, toDate)) {
            invoicesByDate.put(row.getSummary_on(), row);
        }

        Map<LocalDate, CreditNoteRepository.DailyCreditNoteAggregate> creditNotesByDate = new HashMap<>();
        for (var row : creditNoteRepository.aggregateDailyCreditNotes(fromDate, toDate)) {
            creditNotesByDate.put(row.getSummary_on(), row);
        }

        Map<LocalDate, PaymentRepository.DailyPaymentAggregate> paymentsByDate = new HashMap<>();
        for (var row : paymentRepository.aggregateDailyPayments(fromDate, toDate)) {
            paymentsByDate.put(row.getSummary_on(), row);
        }

        Map<LocalDate, ExpenseRepository.DailyExpenseAggregate> expensesByDate = new HashMap<>();
        for (var row : expenseRepository.aggregateDailyExpenses(fromDate, toDate)) {
            expensesByDate.put(row.getSummary_on(), row);
        }

        int correctedDays = 0;
        for (LocalDate cursor = fromDate; !cursor.isAfter(toDate); cursor = cursor.plusDays(1)) {
            LocalDate day = cursor;
            var inv = invoicesByDate.get(day);
            var cn = creditNotesByDate.get(day);
            var pay = paymentsByDate.get(day);
            var exp = expensesByDate.get(day);

            var existingOpt = dailySummaryRepository.findBySummaryOn(day);
            if (existingOpt.isEmpty() && inv == null && cn == null && pay == null && exp == null) {
                continue;
            }

            BigDecimal expectedBilledNet = (inv == null ? FinanceConstants.ZERO : FinanceConstants.money(inv.getBilled_net()))
                    .subtract(cn == null ? FinanceConstants.ZERO : FinanceConstants.money(cn.getTaxable_amount()));
            BigDecimal expectedGst = (inv == null ? FinanceConstants.ZERO : FinanceConstants.money(inv.getGst_billed()))
                    .subtract(cn == null ? FinanceConstants.ZERO : FinanceConstants.money(cn.getGst_amount()));
            BigDecimal expectedGovFee = (inv == null ? FinanceConstants.ZERO : FinanceConstants.money(inv.getGovernment_fees_billed()))
                    .subtract(cn == null ? FinanceConstants.ZERO : FinanceConstants.money(cn.getGovernment_fee_amount()));
            int expectedEnrolments = inv == null || inv.getEnrolments() == null ? 0 : inv.getEnrolments();

            BigDecimal expectedCash = pay == null ? FinanceConstants.ZERO : FinanceConstants.money(pay.getReceived_cash());
            BigDecimal expectedCard = pay == null ? FinanceConstants.ZERO : FinanceConstants.money(pay.getReceived_card());
            BigDecimal expectedUpi = pay == null ? FinanceConstants.ZERO : FinanceConstants.money(pay.getReceived_upi());
            BigDecimal expectedRefunds = pay == null ? FinanceConstants.ZERO : FinanceConstants.money(pay.getRefunds());
            BigDecimal expectedExpenses = exp == null ? FinanceConstants.ZERO : FinanceConstants.money(exp.getTotal_expenses());

            DailySummary summary = existingOpt.orElseGet(() -> DailySummary.builder()
                    .summaryOn(day)
                    .build());

            boolean changed = diff(summary.getBilledNet(), expectedBilledNet)
                    || diff(summary.getGstBilled(), expectedGst)
                    || diff(summary.getGovernmentFeesBilled(), expectedGovFee)
                    || summary.getEnrolments() != expectedEnrolments
                    || diff(summary.getReceivedCash(), expectedCash)
                    || diff(summary.getReceivedCard(), expectedCard)
                    || diff(summary.getReceivedUpi(), expectedUpi)
                    || diff(summary.getRefunds(), expectedRefunds)
                    || diff(summary.getExpenses(), expectedExpenses);

            if (changed) {
                log.warn(
                        "Reconciliation corrected daily_summary for {}: billedNet {}->{}, gst {}->{}, govFee {}->{}, "
                                + "enrolments {}->{}, cash {}->{}, card {}->{}, upi {}->{}, refunds {}->{}, expenses {}->{}",
                        day,
                        summary.getBilledNet(), expectedBilledNet,
                        summary.getGstBilled(), expectedGst,
                        summary.getGovernmentFeesBilled(), expectedGovFee,
                        summary.getEnrolments(), expectedEnrolments,
                        summary.getReceivedCash(), expectedCash,
                        summary.getReceivedCard(), expectedCard,
                        summary.getReceivedUpi(), expectedUpi,
                        summary.getRefunds(), expectedRefunds,
                        summary.getExpenses(), expectedExpenses
                );
                summary.setBilledNet(expectedBilledNet);
                summary.setGstBilled(expectedGst);
                summary.setGovernmentFeesBilled(expectedGovFee);
                summary.setEnrolments(expectedEnrolments);
                summary.setReceivedCash(expectedCash);
                summary.setReceivedCard(expectedCard);
                summary.setReceivedUpi(expectedUpi);
                summary.setRefunds(expectedRefunds);
                summary.setExpenses(expectedExpenses);
                dailySummaryRepository.save(summary);
                correctedDays++;
            }
        }

        // Rebuild daily_course_summary cleanly for the window from invoice_line
        dailyCourseSummaryRepository.deleteBySummaryOnBetween(fromDate, toDate);
        List<InvoiceLineRepository.DailyCourseLineAggregate> courseLines =
                invoiceLineRepository.aggregateDailyCourseLines(fromDate, toDate);
        for (var row : courseLines) {
            if ("GOVERNMENT_FEE".equals(row.getIncome_type())) {
                continue;
            }
            dailyCourseSummaryRepository.upsertAdd(
                    row.getSummary_on(),
                    row.getCourse_code(),
                    row.getCourse_name(),
                    row.getIncome_type(),
                    row.getEnrolments() == null ? 0 : row.getEnrolments(),
                    FinanceConstants.money(row.getBilled_net())
            );
        }

        log.info("Finance summary reconciliation complete for {}..{} ({} day(s) corrected)", fromDate, toDate, correctedDays);
        return correctedDays;
    }

    private boolean diff(BigDecimal actual, BigDecimal expected) {
        return FinanceConstants.money(actual).compareTo(FinanceConstants.money(expected)) != 0;
    }
}
