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
@Table(name = "lesson_skill", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class LessonSkill extends BaseEntity {

    @Column(name = "lesson_note_id", nullable = false)
    private UUID lessonNoteId;

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(name = "lesson_on", nullable = false)
    private LocalDate lessonOn;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Column(name = "skill_code", nullable = false)
    private String skillCode;

    @Column(name = "skill_name", nullable = false)
    private String skillName;

    @Column(name = "rating", nullable = false)
    private int rating;
}
