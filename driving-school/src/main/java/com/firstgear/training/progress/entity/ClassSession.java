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
@Table(name = "class_session", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class ClassSession extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "session_type", nullable = false)
    private ClassSessionType sessionType;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "room", nullable = false)
    private String room;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type")
    private ProgressVehicleType vehicleType;

    @Column(name = "starts_at", nullable = false)
    private Instant startsAt;

    @Column(name = "ends_at", nullable = false)
    private Instant endsAt;

    @Column(name = "teacher_instructor_id")
    private UUID teacherInstructorId;

    @Column(name = "teacher_name", nullable = false)
    private String teacherName;

    @Column(name = "capacity", nullable = false)
    private int capacity;

    @Column(name = "booked_count", nullable = false)
    private int bookedCount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private ClassSessionStatus status = ClassSessionStatus.SCHEDULED;

    @Column(name = "cancel_reason")
    private String cancelReason;
}
