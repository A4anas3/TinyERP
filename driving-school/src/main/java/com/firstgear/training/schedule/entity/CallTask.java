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
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "call_task", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CallTask extends BaseEntity {

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Column(name = "lesson_kind", nullable = false)
    private String lessonKind;

    @Column(name = "lesson_on", nullable = false)
    private LocalDate lessonOn;

    @Column(name = "lesson_from_at", nullable = false)
    private Instant lessonFromAt;

    @Column(name = "learner_id")
    private UUID learnerId;

    @Column(name = "enquiry_id")
    private UUID enquiryId;

    @Column(name = "contact_name", nullable = false)
    private String contactName;

    @Column(name = "contact_phone", nullable = false)
    private String contactPhone;

    @Column(name = "other_contact_name")
    private String otherContactName;

    @Column(name = "other_contact_phone")
    private String otherContactPhone;

    @Column(name = "instructor_name")
    private String instructorName;

    @Column(name = "vehicle_code")
    private String vehicleCode;

    @Column(name = "pickup_address")
    private String pickupAddress;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_type", nullable = false)
    private CallTaskType taskType;

    @Column(name = "reason_text")
    private String reasonText;

    @Column(name = "priority", nullable = false)
    private int priority;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private CallTaskStatus status;

    @Column(name = "due_at", nullable = false)
    private Instant dueAt;

    @Column(name = "next_call_at")
    private Instant nextCallAt;

    @Column(name = "attempts", nullable = false)
    @Builder.Default
    private int attempts = 0;

    @Column(name = "wrong_number", nullable = false)
    @Builder.Default
    private boolean wrongNumber = false;

    @Column(name = "claimed_by_email")
    private String claimedByEmail;

    @Column(name = "claimed_until")
    private Instant claimedUntil;

    @Column(name = "last_called_at")
    private Instant lastCalledAt;

    @Column(name = "last_called_by_email")
    private String lastCalledByEmail;

    @Column(name = "last_outcome")
    private String lastOutcome;

    @Column(name = "last_note")
    private String lastNote;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by_email")
    private String closedByEmail;

    @Enumerated(EnumType.STRING)
    @Column(name = "closed_reason")
    private CallTaskClosedReason closedReason;

    public boolean isOpen() {
        return status.isOpen();
    }

    public boolean isClaimedByAnother(String email, Instant now) {
        return claimedByEmail != null
                && claimedUntil != null
                && claimedUntil.isAfter(now)
                && (email == null || !claimedByEmail.equalsIgnoreCase(email));
    }
}
