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
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "lesson_note", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class LessonNote extends BaseEntity {

    @Column(name = "lesson_id", nullable = false, unique = true)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Column(name = "lesson_on", nullable = false)
    private LocalDate lessonOn;

    @Column(name = "package_lesson_no")
    private Integer packageLessonNo;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private ProgressVehicleType vehicleType;

    @Column(name = "instructor_id", nullable = false)
    private UUID instructorId;

    @Column(name = "instructor_name", nullable = false)
    private String instructorName;

    @Column(name = "instructor_email")
    private String instructorEmail;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private LessonNoteStatus status = LessonNoteStatus.PENDING;

    @Column(name = "practised")
    private String practised;

    @Column(name = "overall_rating")
    private Integer overallRating;

    @Column(name = "next_focus")
    private String nextFocus;

    @Column(name = "staff_note")
    private String staffNote;

    @Column(name = "written_at")
    private Instant writtenAt;

    @Column(name = "written_by_email")
    private String writtenByEmail;

    @Column(name = "lesson_closed_at", nullable = false)
    private Instant lessonClosedAt;
}
