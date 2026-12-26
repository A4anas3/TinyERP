package com.firstgear.finance.service;

import com.firstgear.finance.entity.IncomeType;
import com.firstgear.finance.entity.PaymentMode;
import com.firstgear.finance.repository.DailyCourseSummaryRepository;
import com.firstgear.finance.repository.DailySummaryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Atomic in-transaction summary updater.
 * Always runs in the same transaction as the originating invoice, payment, expense or event.
 */
@Service
@RequiredArgsConstructor
public class SummaryService {

    private final DailySummaryRepository dailySummaryRepository;
    private final DailyCourseSummaryRepository dailyCourseSummaryRepository;

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordEnquiryCreated(LocalDate onDate) {
        dailySummaryRepository.ensureRow(onDate);
        dailySummaryRepository.addDelta(
                onDate, 1, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, 0, 0
        );
    }

    /**
     * Conversion is counted on the date the enquiry was originally created (not the conversion date).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordEnquiryConverted(LocalDate enquiryCreatedOn) {
        dailySummaryRepository.ensureRow(enquiryCreatedOn);
        dailySummaryRepository.addDelta(
                enquiryCreatedOn, 0, 1, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInvoiceIssued(
            LocalDate issuedOn,
            boolean isEnrolment,
            BigDecimal billedNet,
            BigDecimal gstBilled,
            BigDecimal governmentFeesBilled
    ) {
        dailySummaryRepository.ensureRow(issuedOn);
        dailySummaryRepository.addDelta(
                issuedOn,
                0,
                0,
                isEnrolment ? 1 : 0,
                0,
                0,
                0,
                FinanceConstants.money(billedNet),
                FinanceConstants.money(gstBilled),
                FinanceConstants.money(governmentFeesBilled),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                0,
                0,
                0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInvoiceCancelled(
            LocalDate issuedOn,
            boolean isEnrolment,
            BigDecimal billedNet,
            BigDecimal gstBilled,
            BigDecimal governmentFeesBilled
    ) {
        dailySummaryRepository.ensureRow(issuedOn);
        dailySummaryRepository.addDelta(
                issuedOn,
                0,
                0,
                isEnrolment ? -1 : 0,
                0,
                0,
                0,
                FinanceConstants.money(billedNet).negate(),
                FinanceConstants.money(gstBilled).negate(),
                FinanceConstants.money(governmentFeesBilled).negate(),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                0,
                0,
                0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordCourseIncomeDelta(
            LocalDate issuedOn,
            String courseCode,
            String courseName,
            IncomeType incomeType,
            int enrolmentsDelta,
            BigDecimal billedNetDelta
    ) {
        String code = (courseCode == null || courseCode.isBlank()) ? "GENERAL" : courseCode;
        String name = (courseName == null || courseName.isBlank()) ? code : courseName;
        BigDecimal net = incomeType == IncomeType.GOVERNMENT_FEE
                ? FinanceConstants.ZERO
                : FinanceConstants.money(billedNetDelta);
        dailyCourseSummaryRepository.upsertAdd(
                issuedOn,
                code,
                name,
                incomeType.name(),
                enrolmentsDelta,
                net
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordPaymentReceipt(LocalDate paidOn, PaymentMode mode, BigDecimal amount) {
        dailySummaryRepository.ensureRow(paidOn);
        BigDecimal amt = FinanceConstants.money(amount);
        BigDecimal cash = mode == PaymentMode.CASH ? amt : BigDecimal.ZERO;
        BigDecimal card = mode == PaymentMode.CARD ? amt : BigDecimal.ZERO;
        BigDecimal upi = mode == PaymentMode.UPI ? amt : BigDecimal.ZERO;
        dailySummaryRepository.addDelta(
                paidOn, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                cash, card, upi,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordRefund(LocalDate refundOn, BigDecimal amount) {
        dailySummaryRepository.ensureRow(refundOn);
        dailySummaryRepository.addDelta(
                refundOn, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                FinanceConstants.money(amount), BigDecimal.ZERO, 0, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordExpenseDelta(LocalDate expenseOn, BigDecimal amountDelta) {
        dailySummaryRepository.ensureRow(expenseOn);
        dailySummaryRepository.addDelta(
                expenseOn, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, FinanceConstants.money(amountDelta), 0, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordBreakdown(LocalDate onDate) {
        dailySummaryRepository.ensureRow(onDate);
        dailySummaryRepository.addDelta(
                onDate, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, 1, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordLessonOutcome(LocalDate onDate, int completed, int lateCancelled, int noShow) {
        dailySummaryRepository.ensureRow(onDate);
        dailySummaryRepository.addDelta(
                onDate, 0, 0, 0, completed, lateCancelled, noShow,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, 0, 0
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordFirstAttemptRtoTest(LocalDate onDate, boolean passed) {
        dailySummaryRepository.ensureRow(onDate);
        dailySummaryRepository.addDelta(
                onDate, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, 1, passed ? 1 : 0
        );
    }
}
