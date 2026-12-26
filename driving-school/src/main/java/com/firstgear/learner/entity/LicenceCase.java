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

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(schema = "learner", name = "licence_case")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LicenceCase extends BaseEntity {

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "enrolment_id")
    private UUID enrolmentId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "learner_phone")
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Column(name = "course_name")
    private String courseName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Enumerated(EnumType.STRING)
    @Column(name = "handled_by", nullable = false)
    @Builder.Default
    private LicenceHandledBy handledBy = LicenceHandledBy.SCHOOL;

    @Enumerated(EnumType.STRING)
    @Column(name = "stage", nullable = false)
    @Builder.Default
    private LicenceStage stage = LicenceStage.DOCS_PENDING;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "missing_documents", columnDefinition = "text[]")
    private String[] missingDocuments;

    @Column(name = "ll_application_no")
    private String llApplicationNo;

    @Column(name = "ll_test_at")
    private Instant llTestAt;

    @Column(name = "ll_number")
    private String llNumber;

    @Column(name = "ll_issued_on")
    private LocalDate llIssuedOn;

    @Column(name = "dl_eligible_on")
    private LocalDate dlEligibleOn;

    @Column(name = "ll_expires_on")
    private LocalDate llExpiresOn;

    @Column(name = "mock_ready", nullable = false)
    @Builder.Default
    private Boolean mockReady = false;

    @Column(name = "mock_last_score")
    private Integer mockLastScore;

    @Column(name = "dl_test_at")
    private Instant dlTestAt;

    @Column(name = "dl_attempts", nullable = false)
    @Builder.Default
    private Integer dlAttempts = 0;

    @Column(name = "passed_first_try")
    private Boolean passedFirstTry;

    @Column(name = "test_vehicle_id")
    private UUID testVehicleId;

    @Column(name = "test_vehicle_code")
    private String testVehicleCode;

    @Column(name = "dl_number")
    private String dlNumber;

    @Column(name = "dl_issued_on")
    private LocalDate dlIssuedOn;
}
