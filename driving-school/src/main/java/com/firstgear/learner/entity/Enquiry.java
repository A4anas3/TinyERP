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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(schema = "learner", name = "enquiry")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Enquiry extends BaseEntity {

    @Column(name = "enquiry_no", nullable = false, unique = true)
    private String enquiryNo;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "phone", nullable = false)
    private String phone;

    @Column(name = "email")
    private String email;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    @Column(name = "enquirer_name")
    private String enquirerName;

    @Column(name = "enquirer_relation")
    private String enquirerRelation;

    @Column(name = "enquirer_phone")
    private String enquirerPhone;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false)
    private EnquirySource source;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Column(name = "course_code")
    private String courseCode;

    @Column(name = "course_name")
    private String courseName;

    @Column(name = "has_learner_licence", nullable = false)
    @Builder.Default
    private Boolean hasLearnerLicence = false;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "preferred_days", columnDefinition = "text[]")
    private String[] preferredDays;

    @Column(name = "preferred_time_from")
    private LocalTime preferredTimeFrom;

    @Column(name = "preferred_time_to")
    private LocalTime preferredTimeTo;

    @Column(name = "pickup_required", nullable = false)
    @Builder.Default
    private Boolean pickupRequired = false;

    @Column(name = "pickup_address")
    private String pickupAddress;

    @Column(name = "pickup_area")
    private String pickupArea;

    @Column(name = "pickup_lat", precision = 9, scale = 6)
    private BigDecimal pickupLat;

    @Column(name = "pickup_lng", precision = 9, scale = 6)
    private BigDecimal pickupLng;

    @Column(name = "wants_woman_instructor", nullable = false)
    @Builder.Default
    private Boolean wantsWomanInstructor = false;

    @Column(name = "trial_requested", nullable = false)
    @Builder.Default
    private Boolean trialRequested = false;

    @Column(name = "trial_lesson_id")
    private UUID trialLessonId;

    @Column(name = "trial_at")
    private Instant trialAt;

    @Column(name = "trial_instructor_name")
    private String trialInstructorName;

    @Column(name = "trial_status")
    private String trialStatus;

    @Column(name = "trial_feedback")
    private String trialFeedback;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @Builder.Default
    private EnquiryStatus status = EnquiryStatus.NEW;

    @Column(name = "lost_reason")
    private String lostReason;

    @Column(name = "next_follow_up_at")
    private Instant nextFollowUpAt;

    @Column(name = "last_note")
    private String lastNote;

    @Column(name = "assigned_to_email")
    private String assignedToEmail;

    @Column(name = "learner_id")
    private UUID learnerId;

    @Column(name = "converted_at")
    private Instant convertedAt;
}
