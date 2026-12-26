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
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(schema = "learner", name = "learner")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Learner extends BaseEntity {

    @Column(name = "learner_no", nullable = false, unique = true)
    private String learnerNo;

    @Column(name = "enquiry_id")
    private UUID enquiryId;

    @Column(name = "auth_user_id")
    private String authUserId;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "phone", nullable = false)
    private String phone;

    @Column(name = "email")
    private String email;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Column(name = "gender")
    private String gender;

    @Column(name = "address")
    private String address;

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

    @Column(name = "parent_name")
    private String parentName;

    @Column(name = "parent_phone")
    private String parentPhone;

    @Column(name = "parent_email")
    private String parentEmail;

    @Column(name = "parent_can_view", nullable = false)
    @Builder.Default
    private Boolean parentCanView = false;

    @Column(name = "photo_path")
    private String photoPath;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @Builder.Default
    private LearnerStatus status = LearnerStatus.ACTIVE;

    @Column(name = "current_enrolment_id")
    private UUID currentEnrolmentId;

    @Column(name = "current_course_code")
    private String currentCourseCode;

    @Column(name = "current_course_name")
    private String currentCourseName;

    @Column(name = "lessons_total", nullable = false)
    @Builder.Default
    private Integer lessonsTotal = 0;

    @Column(name = "lessons_used", nullable = false)
    @Builder.Default
    private Integer lessonsUsed = 0;

    @Column(name = "lessons_remaining", nullable = false)
    @Builder.Default
    private Integer lessonsRemaining = 0;

    @Column(name = "fee_due", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal feeDue = BigDecimal.ZERO;

    @Column(name = "licence_stage")
    private String licenceStage;

    @Column(name = "ll_expires_on")
    private LocalDate llExpiresOn;

    @Column(name = "documents_complete", nullable = false)
    @Builder.Default
    private Boolean documentsComplete = false;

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
}
