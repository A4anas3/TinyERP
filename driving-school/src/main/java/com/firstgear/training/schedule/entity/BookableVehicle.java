package com.firstgear.training.schedule.entity;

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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "bookable_vehicle", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BookableVehicle extends BaseEntity {

    @Column(name = "vehicle_id", nullable = false, unique = true)
    private UUID vehicleId;

    @Column(name = "code", nullable = false)
    private String code;

    @Column(name = "registration_no", nullable = false)
    private String registrationNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private TrainingVehicleType vehicleType;

    @Column(name = "make")
    private String make;

    @Column(name = "model")
    private String model;

    @Column(name = "transmission")
    private String transmission;

    @Column(name = "dual_control", nullable = false)
    private boolean dualControl;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "bookable", nullable = false)
    private boolean bookable;

    @Column(name = "saved_at", nullable = false)
    private Instant savedAt;
}
