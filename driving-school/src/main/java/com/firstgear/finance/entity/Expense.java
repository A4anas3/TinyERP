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
@Table(name = "expense", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Expense extends BaseEntity {

    @Column(name = "expense_on", nullable = false)
    private LocalDate expenseOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false)
    private ExpenseCategory category;

    @Column(name = "description")
    private String description;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "vehicle_id")
    private UUID vehicleId;

    @Column(name = "vehicle_code")
    private String vehicleCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode")
    private ExpenseMode mode;

    @Column(name = "source_ref")
    private String sourceRef;

    @Column(name = "bill_path")
    private String billPath;
}
