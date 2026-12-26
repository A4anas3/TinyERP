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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "vehicle_usage_log", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VehicleUsageLog extends BaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Column(name = "registration_no", nullable = false)
    private String registrationNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false)
    private UsagePurpose purpose;

    @Column(name = "from_at", nullable = false)
    private Instant fromAt;

    @Column(name = "to_at")
    private Instant toAt;

    @Column(name = "lesson_id")
    private UUID lessonId;

    @Column(name = "lesson_no")
    private String lessonNo;

    @Column(name = "instructor_id")
    private UUID instructorId;

    @Column(name = "instructor_name")
    private String instructorName;

    @Column(name = "learner_id")
    private UUID learnerId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "other_driver_name")
    private String otherDriverName;

    @Column(name = "start_km")
    private Integer startKm;

    @Column(name = "end_km")
    private Integer endKm;
}
