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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "lesson_package", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LessonPackage extends BaseEntity {

    @Column(name = "enrolment_id", nullable = false, unique = true)
    private UUID enrolmentId;

    @Column(name = "enrolment_no")
    private String enrolmentNo;

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name", nullable = false)
    private String learnerName;

    @Column(name = "learner_phone", nullable = false)
    private String learnerPhone;

    @Column(name = "learner_email")
    private String learnerEmail;

    @Column(name = "parent_name")
    private String parentName;

    @Column(name = "parent_phone")
    private String parentPhone;

    @Column(name = "parent_email")
    private String parentEmail;

    @Column(name = "parent_can_view", nullable = false)
    private boolean parentCanView;

    @Column(name = "course_code", nullable = false)
    private String courseCode;

    @Column(name = "course_name", nullable = false)
    private String courseName;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private TrainingVehicleType vehicleType;

    @Column(name = "lesson_minutes", nullable = false)
    private int lessonMinutes;

    @Column(name = "lessons_total", nullable = false)
    private int lessonsTotal;

    @Column(name = "lessons_used", nullable = false)
    @Builder.Default
    private int lessonsUsed = 0;

    @Column(name = "lessons_booked", nullable = false)
    @Builder.Default
    private int lessonsBooked = 0;

    @Column(name = "late_cancel_count", nullable = false)
    @Builder.Default
    private int lateCancelCount = 0;

    @Column(name = "no_show_count", nullable = false)
    @Builder.Default
    private int noShowCount = 0;

    @Column(name = "simulator_sessions", nullable = false)
    private int simulatorSessions;

    @Column(name = "includes_theory", nullable = false)
    private boolean includesTheory;

    @Column(name = "includes_road_signs", nullable = false)
    private boolean includesRoadSigns;

    @Column(name = "includes_test_car", nullable = false)
    private boolean includesTestCar;

    @Column(name = "extra_lesson_price", precision = 12, scale = 2)
    private BigDecimal extraLessonPrice;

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

    @Column(name = "wants_woman_instructor", nullable = false)
    private boolean wantsWomanInstructor;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "preferred_days", columnDefinition = "text[]")
    private String[] preferredDays;

    @Column(name = "preferred_time_from")
    private LocalTime preferredTimeFrom;

    @Column(name = "preferred_time_to")
    private LocalTime preferredTimeTo;

    @Column(name = "has_learner_licence", nullable = false)
    private boolean hasLearnerLicence;

    @Column(name = "ll_number")
    private String llNumber;

    @Column(name = "ll_expires_on")
    private LocalDate llExpiresOn;

    @Column(name = "has_driving_licence", nullable = false)
    private boolean hasDrivingLicence;

    @Column(name = "usual_instructor_id")
    private UUID usualInstructorId;

    @Column(name = "usual_instructor_name")
    private String usualInstructorName;

    @Column(name = "usual_vehicle_id")
    private UUID usualVehicleId;

    @Column(name = "usual_vehicle_code")
    private String usualVehicleCode;

    @Column(name = "last_lesson_on")
    private LocalDate lastLessonOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private PackageStatus status;

    @Column(name = "activated_at", nullable = false)
    private Instant activatedAt;

    public int lessonsLeftToBook() {
        return Math.max(0, lessonsTotal - lessonsUsed - lessonsBooked);
    }

    public int lessonsRemaining() {
        return Math.max(0, lessonsTotal - lessonsUsed);
    }

    public boolean isRefresher() {
        return courseCode != null && courseCode.toUpperCase().contains("REFRESHER");
    }
}
