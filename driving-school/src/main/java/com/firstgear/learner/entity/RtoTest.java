package com.firstgear.learner.entity;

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
@Table(schema = "learner", name = "rto_test")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RtoTest extends BaseEntity {

    @Column(name = "licence_case_id", nullable = false)
    private UUID licenceCaseId;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Enumerated(EnumType.STRING)
    @Column(name = "test_type", nullable = false)
    private RtoTestType testType;

    @Column(name = "attempt_no", nullable = false)
    private Integer attemptNo;

    @Column(name = "rto_office")
    private String rtoOffice;

    @Column(name = "booking_ref")
    private String bookingRef;

    @Column(name = "slot_at", nullable = false)
    private Instant slotAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @Builder.Default
    private RtoTestStatus status = RtoTestStatus.BOOKED;

    @Column(name = "vehicle_id")
    private UUID vehicleId;

    @Column(name = "vehicle_code")
    private String vehicleCode;

    @Column(name = "test_lesson_id")
    private UUID testLessonId;

    @Column(name = "result_note")
    private String resultNote;

    @Column(name = "result_by_email")
    private String resultByEmail;

    @Column(name = "result_at")
    private Instant resultAt;

    @Column(name = "suggested_retest_on")
    private LocalDate suggestedRetestOn;
}
