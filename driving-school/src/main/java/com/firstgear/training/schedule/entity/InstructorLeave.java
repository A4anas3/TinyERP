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
@Table(name = "instructor_leave", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstructorLeave extends BaseEntity {

    @Column(name = "instructor_id", nullable = false)
    private UUID instructorId;

    @Column(name = "instructor_name", nullable = false)
    private String instructorName;

    @Enumerated(EnumType.STRING)
    @Column(name = "leave_type", nullable = false)
    private LeaveType leaveType;

    @Column(name = "from_at", nullable = false)
    private Instant fromAt;

    @Column(name = "to_at", nullable = false)
    private Instant toAt;

    @Column(name = "note")
    private String note;

    @Column(name = "lessons_affected", nullable = false)
    @Builder.Default
    private int lessonsAffected = 0;

    @Column(name = "lessons_moved", nullable = false)
    @Builder.Default
    private int lessonsMoved = 0;

    @Column(name = "lessons_pending", nullable = false)
    @Builder.Default
    private int lessonsPending = 0;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancelled_by_email")
    private String cancelledByEmail;

    public boolean isActive() {
        return cancelledAt == null;
    }

    public boolean overlaps(Instant start, Instant end) {
        return isActive() && fromAt.isBefore(end) && toAt.isAfter(start);
    }
}
