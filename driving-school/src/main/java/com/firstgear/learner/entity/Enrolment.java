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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(schema = "learner", name = "enrolment")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Enrolment extends BaseEntity {

    @Column(name = "enrolment_no", nullable = false, unique = true)
    private String enrolmentNo;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "course_code", nullable = false)
    private String courseCode;

    @Column(name = "course_name", nullable = false)
    private String courseName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Column(name = "lessons_count", nullable = false)
    private Integer lessonsCount;

    @Column(name = "lesson_minutes", nullable = false)
    private Integer lessonMinutes;

    @Column(name = "simulator_sessions", nullable = false)
    private Integer simulatorSessions;

    @Column(name = "includes_licence_help", nullable = false)
    private Boolean includesLicenceHelp;

    @Column(name = "includes_test_car", nullable = false)
    private Boolean includesTestCar;

    @Column(name = "licence_service_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal licenceServiceAmount;

    @Column(name = "extra_lesson_price", precision = 12, scale = 2)
    private BigDecimal extraLessonPrice;

    @Column(name = "list_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal listPrice;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "agreed_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal agreedPrice;

    @Column(name = "form_version")
    private String formVersion;

    @Column(name = "form_pdf_path")
    private String formPdfPath;

    @Column(name = "signature_path")
    private String signaturePath;

    @Column(name = "signed_by_name")
    private String signedByName;

    @Column(name = "signed_at")
    private Instant signedAt;

    @Column(name = "signed_ip")
    private String signedIp;

    @Column(name = "form_token_hash")
    private String formTokenHash;

    @Column(name = "form_token_expires_at")
    private Instant formTokenExpiresAt;

    @Column(name = "form_token_used_at")
    private Instant formTokenUsedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @Builder.Default
    private EnrolmentStatus status = EnrolmentStatus.DRAFT;

    @Column(name = "activated_at")
    private Instant activatedAt;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancel_reason")
    private String cancelReason;
}
