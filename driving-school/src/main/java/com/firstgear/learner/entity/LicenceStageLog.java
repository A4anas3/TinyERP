package com.firstgear.learner.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(schema = "learner", name = "licence_stage_log")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LicenceStageLog extends BaseEntity {

    @Column(name = "licence_case_id", nullable = false)
    private UUID licenceCaseId;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "from_stage")
    private String fromStage;

    @Column(name = "to_stage", nullable = false)
    private String toStage;

    @Column(name = "note")
    private String note;

    @Column(name = "changed_by_email")
    private String changedByEmail;
}
