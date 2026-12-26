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

import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "learner_skill", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class LearnerSkill extends BaseEntity {

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Column(name = "skill_code", nullable = false)
    private String skillCode;

    @Column(name = "skill_name", nullable = false)
    private String skillName;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "latest_rating", nullable = false)
    private int latestRating;

    @Column(name = "previous_rating")
    private Integer previousRating;

    @Column(name = "times_practised", nullable = false)
    private int timesPractised;

    @Column(name = "last_practised_on", nullable = false)
    private LocalDate lastPractisedOn;

    @Column(name = "last_instructor_name")
    private String lastInstructorName;
}
