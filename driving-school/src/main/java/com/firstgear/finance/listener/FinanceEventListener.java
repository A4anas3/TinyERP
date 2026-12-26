package com.firstgear.finance.listener;

import com.firstgear.finance.service.ExpenseService;
import com.firstgear.finance.service.FinanceConstants;
import com.firstgear.finance.service.InvoiceService;
import com.firstgear.finance.service.LearnerAccountService;
import com.firstgear.finance.service.PayrollService;
import com.firstgear.finance.service.SummaryService;
import com.firstgear.shared.event.BreakdownReported;
import com.firstgear.shared.event.EnquiryConverted;
import com.firstgear.shared.event.EnquiryCreated;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.GovernmentFeeAdded;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.RtoTestResultRecorded;
import com.firstgear.shared.event.VehicleCostRecorded;
import com.firstgear.shared.util.BusinessTime;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.time.LocalDate;

/**
 * Same-transaction Spring @EventListener handlers for all cross-module events
 * consumed by the finance module (Prompt 0 & Prompt 4).
 *
 * Events listened to (10 total):
 *  1. EnquiryCreated
 *  2. EnquiryConverted
 *  3. EnrolmentActivated
 *  4. EnrolmentCancelled
 *  5. LearnerContactChanged
 *  6. GovernmentFeeAdded
 *  7. RtoTestResultRecorded
 *  8. BreakdownReported
 *  9. VehicleCostRecorded
 * 10. LessonClosed
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class FinanceEventListener {

    private final SummaryService summaryService;
    private final InvoiceService invoiceService;
    private final LearnerAccountService learnerAccountService;
    private final ExpenseService expenseService;
    private final PayrollService payrollService;
    private final JdbcTemplate jdbcTemplate;

    @EventListener
    public void onEnquiryCreated(EnquiryCreated event) {
        LocalDate onDate = event.createdOn() != null ? event.createdOn() : FinanceConstants.todayIst();
        summaryService.recordEnquiryCreated(onDate);
    }

    @EventListener
    public void onEnquiryConverted(EnquiryConverted event) {
        // Business rule 13 & Test 9: count conversion on the enquiry's ORIGINAL creation date
        LocalDate enquiryCreatedOn = event.enquiryCreatedOn() != null
                ? event.enquiryCreatedOn()
                : FinanceConstants.todayIst();
        summaryService.recordEnquiryConverted(enquiryCreatedOn);
    }

    @EventListener
    public void onEnrolmentActivated(EnrolmentActivated event) {
        invoiceService.createForEnrolment(event);
    }

    @EventListener
    public void onEnrolmentCancelled(EnrolmentCancelled event) {
        // Business rule 10: mark account for settlement; staff decide any refund
        learnerAccountService.markNeedsSettlement(event.learnerId());
    }

    @EventListener
    public void onLearnerContactChanged(LearnerContactChanged event) {
        // Updates learner_account and open instalments ONLY; never changes issued bills or receipts
        learnerAccountService.updateContactCopies(
                event.learnerId(),
                event.fullName(),
                event.phone(),
                event.email(),
                event.parentEmail(),
                event.parentCanView()
        );
    }

    @EventListener
    public void onGovernmentFeeAdded(GovernmentFeeAdded event) {
        invoiceService.createForGovernmentFee(event);
    }

    @EventListener
    public void onRtoTestResultRecorded(RtoTestResultRecorded event) {
        if ("DRIVING".equalsIgnoreCase(event.testType()) && event.attemptNo() == 1) {
            LocalDate testDate = event.testOn() != null ? event.testOn() : FinanceConstants.todayIst();
            boolean passed = "PASSED".equalsIgnoreCase(event.status());
            summaryService.recordFirstAttemptRtoTest(testDate, passed);
        }
    }

    @EventListener
    public void onBreakdownReported(BreakdownReported event) {
        LocalDate onDate = event.reportedAt() != null ? BusinessTime.toBusinessDate(event.reportedAt()) : FinanceConstants.todayIst();
        summaryService.recordBreakdown(onDate);
    }

    @EventListener
    public void onVehicleCostRecorded(VehicleCostRecorded event) {
        expenseService.upsertFromVehicleCost(event);
    }

    @EventListener
    public void onLessonClosed(LessonClosed event) {
        LocalDate lessonDate = event.taughtOn() != null ? event.taughtOn() : FinanceConstants.todayIst();
        String outcome = event.outcome() == null ? "" : event.outcome().trim().toUpperCase();

        // M33: record lessonId once so repeated LessonClosed events never double-count daily lesson stats
        int inserted = jdbcTemplate.update(
                """
                INSERT INTO finance.processed_lesson (lesson_id, outcome, taught_on, processed_at)
                VALUES (?, ?, ?, now())
                ON CONFLICT (lesson_id) DO NOTHING
                """,
                event.lessonId(),
                outcome.isEmpty() ? "UNKNOWN" : outcome,
                Date.valueOf(lessonDate)
        );

        if (inserted > 0) {
            int completed = 0;
            int lateCancelled = 0;
            int noShow = 0;
            switch (outcome) {
                case "COMPLETED" -> completed = 1;
                case "LATE_CANCELLED", "LATE_CANCEL" -> lateCancelled = 1;
                case "NO_SHOW" -> noShow = 1;
                default -> { }
            }
            if (completed + lateCancelled + noShow > 0) {
                summaryService.recordLessonOutcome(lessonDate, completed, lateCancelled, noShow);
            }
        } else {
            log.info("Skipping duplicate daily summary count for LessonClosed lessonId={}", event.lessonId());
        }

        // Instructor teaching pay entry (idempotent by lessonId)
        if (event.instructorId() != null && event.minutes() > 0 && event.hourlyRate() != null) {
            payrollService.recordTeachingEntry(
                    event.lessonId(),
                    event.lessonNo(),
                    event.instructorId(),
                    event.instructorName(),
                    event.instructorEmail(),
                    lessonDate,
                    event.minutes(),
                    event.hourlyRate()
            );
        }

        // Chargeable extra/late-cancelled/no-show lesson bill (idempotent by sourceRef LESSON:{id})
        // M15: trial lessons have learnerId == null / charge 0 and stay free
        if (event.learnerId() != null && event.extraChargeAmount() != null && event.extraChargeAmount().signum() > 0) {
            String reason = switch (outcome) {
                case "LATE_CANCELLED", "LATE_CANCEL" -> "Late cancellation charge";
                case "NO_SHOW" -> "No-show lesson charge";
                default -> "Extra lesson";
            };
            invoiceService.createForExtraLesson(
                    event.lessonId(),
                    event.lessonNo(),
                    lessonDate,
                    event.learnerId(),
                    event.learnerName(),
                    event.learnerPhone(),
                    learnerAccountService.findLearnerEmail(event.learnerId()),
                    event.courseCode(),
                    event.courseName(),
                    event.extraChargeAmount(),
                    reason
            );
        }
    }
}
