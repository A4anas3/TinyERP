package com.firstgear.finance.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "payroll", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Payroll extends BaseEntity {

    @Column(name = "instructor_id", nullable = false)
    private UUID instructorId;

    @Column(name = "instructor_name", nullable = false)
    private String instructorName;

    @Column(name = "month", nullable = false)
    private LocalDate month;

    @Builder.Default
    @Column(name = "lessons_count", nullable = false)
    private Integer lessonsCount = 0;

    @Builder.Default
    @Column(name = "total_minutes", nullable = false)
    private Integer totalMinutes = 0;

    @Builder.Default
    @Column(name = "gross_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal grossAmount = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "addition_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal additionAmount = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "deduction_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal deductionAmount = BigDecimal.ZERO;

    @Column(name = "adjustment_note")
    private String adjustmentNote;

    @Builder.Default
    @Column(name = "net_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal netAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private PayrollStatus status;

    @Column(name = "paid_on")
    private LocalDate paidOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_mode")
    private ExpenseMode paymentMode;

    @Column(name = "payment_ref")
    private String paymentRef;
}
