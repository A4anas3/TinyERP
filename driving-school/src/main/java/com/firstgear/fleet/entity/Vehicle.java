package com.firstgear.fleet.entity;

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
import lombok.experimental.SuperBuilder;

import java.time.LocalDate;

@Entity
@Table(name = "vehicle", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@SuperBuilder
public class Vehicle extends FleetBaseEntity {

    @Column(name = "code", nullable = false, unique = true)
    private String code;

    @Column(name = "registration_no", nullable = false, unique = true)
    private String registrationNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Column(name = "make")
    private String make;

    @Column(name = "model")
    private String model;

    @Column(name = "manufacture_year")
    private Integer manufactureYear;

    @Enumerated(EnumType.STRING)
    @Column(name = "fuel_type", nullable = false)
    private FuelType fuelType;

    @Enumerated(EnumType.STRING)
    @Column(name = "transmission")
    private TransmissionType transmission;

    @Builder.Default
    @Column(name = "dual_control", nullable = false)
    private Boolean dualControl = Boolean.FALSE;

    @Column(name = "chassis_no")
    private String chassisNo;

    @Column(name = "engine_no")
    private String engineNo;

    @Column(name = "registered_on")
    private LocalDate registeredOn;

    @Builder.Default
    @Column(name = "odometer_km", nullable = false)
    private Integer odometerKm = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private VehicleStatus status;

    @Column(name = "status_note")
    private String statusNote;

    @Column(name = "insurance_expires_on")
    private LocalDate insuranceExpiresOn;

    @Column(name = "puc_expires_on")
    private LocalDate pucExpiresOn;

    @Column(name = "fitness_expires_on")
    private LocalDate fitnessExpiresOn;

    @Column(name = "next_paper_expiry_on")
    private LocalDate nextPaperExpiryOn;

    @Column(name = "next_service_on")
    private LocalDate nextServiceOn;

    @Column(name = "next_service_km")
    private Integer nextServiceKm;

    @Column(name = "last_service_on")
    private LocalDate lastServiceOn;

    @Builder.Default
    @Column(name = "breakdown_count", nullable = false)
    private Integer breakdownCount = 0;

    @Column(name = "photo_path")
    private String photoPath;
}
