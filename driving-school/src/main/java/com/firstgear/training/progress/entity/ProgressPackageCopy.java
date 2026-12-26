package com.firstgear.training.progress.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Local copy of learner enrolment facts used by WP6 for /me and parent lookup
 * while training.api.LessonQuery does not expose email-based queries.
 */
@Entity
@Table(name = "progress_package_copy", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class ProgressPackageCopy extends BaseEntity {

    @Column(name = "enrolment_id", nullable = false, unique = true)
    private UUID enrolmentId;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Column(name = "parent_email")
    private String parentEmail;

    @Column(name = "parent_can_view", nullable = false)
    private boolean parentCanView;

    @Column(name = "course_code")
    private String courseCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Column(name = "includes_theory", nullable = false)
    private boolean includesTheory;

    @Column(name = "includes_road_signs", nullable = false)
    private boolean includesRoadSigns;

    @Column(name = "simulator_sessions", nullable = false)
    private int simulatorSessions;

    @Column(name = "status", nullable = false)
    private String status = "ACTIVE";

    @Column(name = "activated_at", nullable = false)
    private Instant activatedAt;
}
