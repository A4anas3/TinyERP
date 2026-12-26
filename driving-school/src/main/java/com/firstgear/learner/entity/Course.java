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

@Entity
@Table(schema = "learner", name = "course")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Course extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true)
    private String code;

    @Column(name = "name", nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private VehicleType vehicleType;

    @Enumerated(EnumType.STRING)
    @Column(name = "pricing_type", nullable = false)
    private PricingType pricingType;

    @Column(name = "price", nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    @Column(name = "driving_lessons", nullable = false)
    private Integer drivingLessons;

    @Column(name = "lesson_minutes", nullable = false)
    private Integer lessonMinutes;

    @Column(name = "simulator_sessions", nullable = false)
    private Integer simulatorSessions;

    @Column(name = "includes_theory", nullable = false)
    private Boolean includesTheory;

    @Column(name = "includes_road_signs", nullable = false)
    private Boolean includesRoadSigns;

    @Column(name = "includes_pickup", nullable = false)
    private Boolean includesPickup;

    @Column(name = "includes_licence_help", nullable = false)
    private Boolean includesLicenceHelp;

    @Column(name = "includes_test_car", nullable = false)
    private Boolean includesTestCar;

    @Column(name = "licence_service_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal licenceServiceAmount;

    @Column(name = "extra_lesson_price", precision = 12, scale = 2)
    private BigDecimal extraLessonPrice;

    @Column(name = "min_age", nullable = false)
    @Builder.Default
    private Integer minAge = 18;

    @Column(name = "next_course_code")
    private String nextCourseCode;

    @Column(name = "active", nullable = false)
    @Builder.Default
    private Boolean active = true;
}
