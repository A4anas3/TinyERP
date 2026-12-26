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
@Table(name = "class_booking", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class ClassBooking extends BaseEntity {

    @Column(name = "session_id", nullable = false)
    private UUID sessionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "session_type", nullable = false)
    private ClassSessionType sessionType;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "room", nullable = false)
    private String room;

    @Column(name = "starts_at", nullable = false)
    private Instant startsAt;

    @Column(name = "ends_at", nullable = false)
    private Instant endsAt;

    @Column(name = "package_id", nullable = false)
    private UUID packageId;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private ClassBookingStatus status = ClassBookingStatus.BOOKED;

    @Column(name = "booked_via", nullable = false)
    private String bookedVia = "APP";

    @Column(name = "marked_by_email")
    private String markedByEmail;

    @Column(name = "marked_at")
    private Instant markedAt;
}
