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
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "service_record", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ServiceRecord extends BaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "service_type", nullable = false)
    private ServiceType serviceType;

    @Column(name = "breakdown_id")
    private UUID breakdownId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private ServiceStatus status;

    @Column(name = "garage_name")
    private String garageName;

    @Column(name = "garage_phone")
    private String garagePhone;

    @Column(name = "planned_from", nullable = false)
    private Instant plannedFrom;

    @Column(name = "planned_to", nullable = false)
    private Instant plannedTo;

    @Column(name = "actual_in_at")
    private Instant actualInAt;

    @Column(name = "actual_out_at")
    private Instant actualOutAt;

    @Column(name = "odometer_km")
    private Integer odometerKm;

    @Column(name = "work_done")
    private String workDone;

    @Column(name = "cost", precision = 12, scale = 2)
    private BigDecimal cost;

    @Column(name = "bill_path")
    private String billPath;

    @Column(name = "next_service_on")
    private LocalDate nextServiceOn;

    @Column(name = "next_service_km")
    private Integer nextServiceKm;
}
