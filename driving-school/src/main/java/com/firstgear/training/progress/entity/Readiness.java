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

@Entity
@Table(name = "readiness", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class Readiness extends BaseEntity {

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Column(name = "mock_ready", nullable = false)
    private boolean mockReady;

    @Column(name = "last_score_percent")
    private Integer lastScorePercent;

    @Column(name = "good_in_a_row", nullable = false)
    private int goodInARow;

    @Column(name = "tests_taken", nullable = false)
    private int testsTaken;

    @Column(name = "last_test_at")
    private Instant lastTestAt;
}
