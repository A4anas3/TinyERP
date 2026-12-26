package com.firstgear.training.schedule;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.ShiftName;
import com.firstgear.training.schedule.repository.BookableVehicleRepository;
import com.firstgear.training.schedule.repository.InstructorRateRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.InstructorShiftRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.service.PackageService;
import com.firstgear.training.schedule.service.VehicleCopyService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/**
 * Shared test fixture helper for WP5 integration tests.
 */
final class TrainingTestFixtures {

    private TrainingTestFixtures() {
    }

    static UUID createInstructorWithShiftAndRate(JdbcTemplate jdbc, String code, String name, String email,
                                                 InstructorGender gender, boolean car, boolean scooter,
                                                 BigDecimal rate, LocalDate rateFrom) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO training.instructor
                    (id, code, full_name, phone, email, gender, can_teach_car, can_teach_scooter, max_minutes_per_day, has_rate, active)
                VALUES (?, ?, ?, '9800000001', ?, ?, ?, ?, 480, ?, true)
                """,
                id, code, name, email, gender.name(), car, scooter, rate != null
        );
        if (rate != null) {
            jdbc.update(
                    """
                    INSERT INTO training.instructor_rate (id, instructor_id, instructor_name, hourly_rate, from_date)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    UUID.randomUUID(), id, name, rate, rateFrom
            );
        }
        // Full week shift 06:00-20:00
        for (int dow = 1; dow <= 7; dow++) {
            jdbc.update(
                    """
                    INSERT INTO training.instructor_shift (id, instructor_id, day_of_week, shift_name, from_time, to_time, valid_from)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    UUID.randomUUID(), id, dow, ShiftName.MORNING.name(),
                    LocalTime.of(6, 0), LocalTime.of(20, 0), LocalDate.now().minusDays(30)
            );
        }
        return id;
    }

    static UUID createVehicle(VehicleCopyService vehicleCopyService, String code, String reg,
                              String type, boolean dualControl, String status) {
        UUID id = UUID.randomUUID();
        vehicleCopyService.onVehicleSaved(new VehicleSaved(
                id, code, reg, type, "Maruti", "Swift", "PETROL", "MANUAL", dualControl, status, Instant.now()
        ));
        return id;
    }

    static UUID createLearnerAndActivatePackage(PackageService packageService, JdbcTemplate jdbc,
                                                String name, String phone, String email,
                                                String courseCode, String vehicleType,
                                                int lessonsCount, int lessonMinutes,
                                                boolean pickup, boolean wantsWoman,
                                                boolean hasLl, LocalDate llExpiresOn,
                                                String parentName, String parentPhone, String parentEmail,
                                                boolean parentCanView) {
        UUID learnerId = UUID.randomUUID();
        UUID enrolmentId = UUID.randomUUID();
        packageService.onEnrolmentActivated(new EnrolmentActivated(
                enrolmentId, "ENR-" + enrolmentId.toString().substring(0, 8),
                learnerId, "LRN-" + learnerId.toString().substring(0, 8),
                name, phone, email, "Pune",
                parentEmail, parentCanView,
                courseCode, courseCode, vehicleType,
                lessonsCount, lessonMinutes, 0,
                pickup, false, false, false, true,
                BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                pickup, pickup ? "FC Road, Pune" : null, "Deccan",
                null, null, wantsWoman, hasLl,
                List.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"),
                LocalTime.of(6, 0), LocalTime.of(20, 0),
                hasLl ? "MH12LL001" : null, hasLl ? LocalDate.now().minusDays(40) : null, llExpiresOn,
                Instant.now()
        ));
        if (parentName != null || parentPhone != null) {
            jdbc.update(
                    "UPDATE training.lesson_package SET parent_name = ?, parent_phone = ? WHERE enrolment_id = ?",
                    parentName, parentPhone, enrolmentId
            );
        }
        return jdbc.queryForObject(
                "SELECT id FROM training.lesson_package WHERE enrolment_id = ?",
                UUID.class, enrolmentId
        );
    }

    static JsonNode readJson(ObjectMapper mapper, String json) {
        try {
            return mapper.readTree(json);
        } catch (Exception ex) {
            throw new RuntimeException(ex);
        }
    }
}
