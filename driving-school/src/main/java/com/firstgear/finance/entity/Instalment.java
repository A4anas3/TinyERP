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
@Table(name = "instalment", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Instalment extends BaseEntity {

    @Column(name = "invoice_id", nullable = false)
    private UUID invoiceId;

    @Column(name = "invoice_no")
    private String invoiceNo;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "course_name")
    private String courseName;

    @Column(name = "instalment_no", nullable = false)
    private Integer instalmentNo;

    @Column(name = "label", nullable = false)
    private String label;

    @Column(name = "due_on")
    private LocalDate dueOn;

    @Builder.Default
    @Column(name = "due_before_test", nullable = false)
    private Boolean dueBeforeTest = Boolean.FALSE;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Builder.Default
    @Column(name = "paid_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private InstalmentStatus status;
}
