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
@Table(name = "mock_test", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class MockTest extends BaseEntity {

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private MockTestStatus status = MockTestStatus.STARTED;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "question_count", nullable = false)
    private int questionCount;

    @Column(name = "correct_count")
    private Integer correctCount;

    @Column(name = "score_percent")
    private Integer scorePercent;

    @Column(name = "pass_percent", nullable = false)
    private int passPercent;

    @Column(name = "passed")
    private Boolean passed;
}
