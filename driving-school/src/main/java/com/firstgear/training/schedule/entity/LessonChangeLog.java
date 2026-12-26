package com.firstgear.training.schedule.entity;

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
@Table(name = "lesson_change_log", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LessonChangeLog extends BaseEntity {

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "action", nullable = false)
    private LessonChangeAction action;

    @Column(name = "old_value")
    private String oldValue;

    @Column(name = "new_value")
    private String newValue;

    @Column(name = "reason")
    private String reason;

    @Column(name = "source_ref")
    private String sourceRef;

    @Column(name = "done_by_email")
    private String doneByEmail;

    @Column(name = "done_at", nullable = false)
    private Instant doneAt;
}
