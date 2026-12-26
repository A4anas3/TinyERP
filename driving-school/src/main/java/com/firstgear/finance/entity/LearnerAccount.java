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
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "learner_account", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LearnerAccount extends BaseEntity {

    @Column(name = "learner_id", nullable = false, unique = true)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Column(name = "parent_email")
    private String parentEmail;

    @Builder.Default
    @Column(name = "parent_can_view", nullable = false)
    private Boolean parentCanView = Boolean.FALSE;

    @Column(name = "course_name")
    private String courseName;

    @Builder.Default
    @Column(name = "total_billed", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalBilled = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "total_paid", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalPaid = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "total_due", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalDue = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "overdue_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal overdueAmount = BigDecimal.ZERO;

    @Column(name = "next_due_on")
    private LocalDate nextDueOn;

    @Column(name = "last_payment_at")
    private OffsetDateTime lastPaymentAt;

    @Builder.Default
    @Column(name = "needs_settlement", nullable = false)
    private Boolean needsSettlement = Boolean.FALSE;
}
