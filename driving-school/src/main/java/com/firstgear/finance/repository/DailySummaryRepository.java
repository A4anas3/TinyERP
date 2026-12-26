package com.firstgear.finance.repository;

import com.firstgear.finance.entity.DailySummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DailySummaryRepository extends JpaRepository<DailySummary, UUID> {

    Optional<DailySummary> findBySummaryOn(LocalDate summaryOn);

    List<DailySummary> findBySummaryOnBetweenOrderBySummaryOnAsc(LocalDate fromDate, LocalDate toDate);

    @Modifying
    @Query(value = """
            INSERT INTO finance.daily_summary (summary_on, created_at, updated_at, version)
            VALUES (:summaryOn, now(), now(), 0)
            ON CONFLICT (summary_on) DO NOTHING
            """, nativeQuery = true)
    void ensureRow(@Param("summaryOn") LocalDate summaryOn);

    @Modifying
    @Query(value = """
            UPDATE finance.daily_summary
            SET enquiries = enquiries + :enquiries,
                enquiries_converted = enquiries_converted + :enquiriesConverted,
                enrolments = enrolments + :enrolments,
                lessons_completed = lessons_completed + :lessonsCompleted,
                lessons_late_cancelled = lessons_late_cancelled + :lessonsLateCancelled,
                lessons_no_show = lessons_no_show + :lessonsNoShow,
                billed_net = billed_net + :billedNet,
                gst_billed = gst_billed + :gstBilled,
                government_fees_billed = government_fees_billed + :governmentFeesBilled,
                received_cash = received_cash + :receivedCash,
                received_card = received_card + :receivedCard,
                received_upi = received_upi + :receivedUpi,
                refunds = refunds + :refunds,
                expenses = expenses + :expenses,
                breakdowns = breakdowns + :breakdowns,
                first_tests_taken = first_tests_taken + :firstTestsTaken,
                first_tests_passed = first_tests_passed + :firstTestsPassed,
                updated_at = now()
            WHERE summary_on = :summaryOn
            """, nativeQuery = true)
    int addDelta(
            @Param("summaryOn") LocalDate summaryOn,
            @Param("enquiries") int enquiries,
            @Param("enquiriesConverted") int enquiriesConverted,
            @Param("enrolments") int enrolments,
            @Param("lessonsCompleted") int lessonsCompleted,
            @Param("lessonsLateCancelled") int lessonsLateCancelled,
            @Param("lessonsNoShow") int lessonsNoShow,
            @Param("billedNet") BigDecimal billedNet,
            @Param("gstBilled") BigDecimal gstBilled,
            @Param("governmentFeesBilled") BigDecimal governmentFeesBilled,
            @Param("receivedCash") BigDecimal receivedCash,
            @Param("receivedCard") BigDecimal receivedCard,
            @Param("receivedUpi") BigDecimal receivedUpi,
            @Param("refunds") BigDecimal refunds,
            @Param("expenses") BigDecimal expenses,
            @Param("breakdowns") int breakdowns,
            @Param("firstTestsTaken") int firstTestsTaken,
            @Param("firstTestsPassed") int firstTestsPassed
    );
}
