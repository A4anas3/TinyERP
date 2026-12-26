package com.firstgear.fleet.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.SuperBuilder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(
    name = "vehicle_monthly_cost",
    schema = "fleet",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_vehicle_monthly_cost_vehicle_month",
        columnNames = {"vehicle_id", "month"}
    )
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@SuperBuilder
public class VehicleMonthlyCost extends FleetBaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Column(name = "month", nullable = false)
    private LocalDate month;

    @Builder.Default
    @Column(name = "fuel_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal fuelCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "service_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal serviceCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "paper_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal paperCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "fine_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal fineCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "total_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "km_run", nullable = false)
    private Integer kmRun = 0;

    @Builder.Default
    @Column(name = "lessons_count", nullable = false)
    private Integer lessonsCount = 0;

    @Builder.Default
    @Column(name = "breakdown_count", nullable = false)
    private Integer breakdownCount = 0;

    @Builder.Default
    @Column(name = "downtime_minutes", nullable = false)
    private Integer downtimeMinutes = 0;
}
