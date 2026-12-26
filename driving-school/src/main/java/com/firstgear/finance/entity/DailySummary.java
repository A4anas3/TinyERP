package com.firstgear.finance.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "daily_summary", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DailySummary extends BaseEntity {

    @Column(name = "summary_on", nullable = false, unique = true)
    private LocalDate summaryOn;

    @Builder.Default
    @Column(name = "enquiries", nullable = false)
    private Integer enquiries = 0;

    @Builder.Default
    @Column(name = "enquiries_converted", nullable = false)
    private Integer enquiriesConverted = 0;

    @Builder.Default
    @Column(name = "enrolments", nullable = false)
    private Integer enrolments = 0;

    @Builder.Default
    @Column(name = "lessons_completed", nullable = false)
    private Integer lessonsCompleted = 0;

    @Builder.Default
    @Column(name = "lessons_late_cancelled", nullable = false)
    private Integer lessonsLateCancelled = 0;

    @Builder.Default
    @Column(name = "lessons_no_show", nullable = false)
    private Integer lessonsNoShow = 0;

    @Builder.Default
    @Column(name = "billed_net", nullable = false, precision = 12, scale = 2)
    private BigDecimal billedNet = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "gst_billed", nullable = false, precision = 12, scale = 2)
    private BigDecimal gstBilled = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "government_fees_billed", nullable = false, precision = 12, scale = 2)
    private BigDecimal governmentFeesBilled = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "received_cash", nullable = false, precision = 12, scale = 2)
    private BigDecimal receivedCash = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "received_card", nullable = false, precision = 12, scale = 2)
    private BigDecimal receivedCard = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "received_upi", nullable = false, precision = 12, scale = 2)
    private BigDecimal receivedUpi = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "refunds", nullable = false, precision = 12, scale = 2)
    private BigDecimal refunds = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "expenses", nullable = false, precision = 12, scale = 2)
    private BigDecimal expenses = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "breakdowns", nullable = false)
    private Integer breakdowns = 0;

    @Builder.Default
    @Column(name = "first_tests_taken", nullable = false)
    private Integer firstTestsTaken = 0;

    @Builder.Default
    @Column(name = "first_tests_passed", nullable = false)
    private Integer firstTestsPassed = 0;
}
