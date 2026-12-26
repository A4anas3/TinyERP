package com.firstgear.training.progress.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "lesson_feedback", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class LessonFeedback extends BaseEntity {

    @Column(name = "lesson_id", nullable = false, unique = true)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Column(name = "lesson_on", nullable = false)
    private LocalDate lessonOn;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "instructor_id", nullable = false)
    private UUID instructorId;

    @Column(name = "instructor_name", nullable = false)
    private String instructorName;

    @Column(name = "rating", nullable = false)
    private int rating;

    @Column(name = "comment")
    private String comment;

    @Column(name = "handled_by_email")
    private String handledByEmail;

    @Column(name = "handled_note")
    private String handledNote;

    @Column(name = "handled_at")
    private Instant handledAt;
}
