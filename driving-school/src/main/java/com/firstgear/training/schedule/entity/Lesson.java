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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "lesson", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Lesson extends BaseEntity {

    @Column(name = "lesson_no", nullable = false, unique = true)
    private String lessonNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false)
    private LessonKind kind;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private LessonStatus status;

    @Column(name = "package_id")
    private UUID packageId;

    @Column(name = "enrolment_id")
    private UUID enrolmentId;

    @Column(name = "enquiry_id")
    private UUID enquiryId;

    @Column(name = "rto_test_id")
    private UUID rtoTestId;

    @Column(name = "learner_id")
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Column(name = "course_code")
    private String courseCode;

    @Column(name = "course_name")
    private String courseName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private TrainingVehicleType vehicleType;

    @Column(name = "instructor_id")
    private UUID instructorId;

    @Column(name = "instructor_name")
    private String instructorName;

    @Column(name = "instructor_phone")
    private String instructorPhone;

    @Column(name = "instructor_email")
    private String instructorEmail;

    @Column(name = "vehicle_id")
    private UUID vehicleId;

    @Column(name = "vehicle_code")
    private String vehicleCode;

    @Column(name = "registration_no")
    private String registrationNo;

    @Column(name = "lesson_on", nullable = false)
    private LocalDate lessonOn;

    @Column(name = "from_at", nullable = false)
    private Instant fromAt;

    @Column(name = "to_at", nullable = false)
    private Instant toAt;

    @Column(name = "busy_from_at", nullable = false)
    private Instant busyFromAt;

    @Column(name = "busy_to_at", nullable = false)
    private Instant busyToAt;

    @Column(name = "lesson_minutes", nullable = false)
    private int lessonMinutes;

    @Column(name = "pickup_required", nullable = false)
    private boolean pickupRequired;

    @Column(name = "pickup_address")
    private String pickupAddress;

    @Column(name = "pickup_area")
    private String pickupArea;

    @Column(name = "pickup_lat", precision = 9, scale = 6)
    private BigDecimal pickupLat;

    @Column(name = "pickup_lng", precision = 9, scale = 6)
    private BigDecimal pickupLng;

    @Enumerated(EnumType.STRING)
    @Column(name = "booked_via", nullable = false)
    private BookedVia bookedVia;

    @Column(name = "charge_amount", precision = 12, scale = 2)
    private BigDecimal chargeAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "confirmation_status", nullable = false)
    @Builder.Default
    private ConfirmationStatus confirmationStatus = ConfirmationStatus.PENDING;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "confirmed_via")
    private ConfirmationVia confirmedVia;

    @Column(name = "confirmed_by_email")
    private String confirmedByEmail;

    @Column(name = "call_attempts", nullable = false)
    @Builder.Default
    private int callAttempts = 0;

    @Column(name = "last_call_at")
    private Instant lastCallAt;

    @Column(name = "last_call_outcome")
    private String lastCallOutcome;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "taught_minutes")
    private Integer taughtMinutes;

    @Column(name = "start_km")
    private Integer startKm;

    @Column(name = "end_km")
    private Integer endKm;

    @Column(name = "hourly_rate", precision = 12, scale = 2)
    private BigDecimal hourlyRate;

    @Column(name = "package_lesson_no")
    private Integer packageLessonNo;

    @Column(name = "trial_feedback")
    private String trialFeedback;

    @Column(name = "attention_reason")
    private String attentionReason;

    @Column(name = "attention_ref")
    private String attentionRef;

    @Column(name = "reassign_tries", nullable = false)
    @Builder.Default
    private int reassignTries = 0;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "cancelled_by")
    private CancelledBy cancelledBy;

    @Column(name = "cancel_reason")
    private String cancelReason;

    @Column(name = "late_waived", nullable = false)
    @Builder.Default
    private boolean lateWaived = false;

    @Column(name = "waive_reason")
    private String waiveReason;

    @Column(name = "moved_from_lesson_id")
    private UUID movedFromLessonId;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by_email")
    private String closedByEmail;

    public boolean isOpen() {
        return status == LessonStatus.BOOKED
                || status == LessonStatus.NEEDS_REASSIGNMENT
                || status == LessonStatus.IN_PROGRESS;
    }

    public boolean isClosed() {
        return !isOpen();
    }

    public String purpose() {
        return kind == LessonKind.TEST_DAY ? "TEST_DAY" : "LESSON";
    }
}
