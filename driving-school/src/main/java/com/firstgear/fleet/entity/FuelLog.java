package com.firstgear.fleet.entity;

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
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "fuel_log", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FuelLog extends BaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Column(name = "filled_at", nullable = false)
    private Instant filledAt;

    @Column(name = "quantity", nullable = false, precision = 8, scale = 2)
    private BigDecimal quantity;

    @Enumerated(EnumType.STRING)
    @Column(name = "quantity_unit", nullable = false)
    private FuelUnit quantityUnit;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "odometer_km", nullable = false)
    private Integer odometerKm;

    @Column(name = "km_since_last")
    private Integer kmSinceLast;

    @Column(name = "filled_by_name")
    private String filledByName;

    @Column(name = "filled_by_email")
    private String filledByEmail;

    @Column(name = "receipt_path")
    private String receiptPath;
}
