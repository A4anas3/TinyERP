package com.firstgear.fleet.listener;

import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.fleet.service.BreakdownService;
import com.firstgear.fleet.service.FleetCostService;
import com.firstgear.fleet.service.FleetTimeUtils;
import com.firstgear.fleet.service.TrafficFineService;
import com.firstgear.fleet.service.VehicleService;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.LessonStarted;
import com.firstgear.shared.event.LessonsReassigned;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class TrainingEventListener {

    private final VehicleUsageLogRepository usageLogRepository;
    private final VehicleRepository vehicleRepository;
    private final FleetCostService fleetCostService;
    private final BreakdownService breakdownService;
    private final VehicleService vehicleService;
    private final TrafficFineService trafficFineService;
    @EventListener
    public void onLessonStarted(LessonStarted event) {
        if (event.lessonId() == null || event.vehicleId() == null) {
            return;
        }
        if (usageLogRepository.existsByLessonId(event.lessonId())) {
            log.debug("Usage log already exists for lessonId={}, skipping duplicate LessonStarted", event.lessonId());
            return;
        }

        Optional<Vehicle> vehicleOpt = vehicleRepository.findById(event.vehicleId());
        String vehicleCode = event.vehicleCode() != null
            ? event.vehicleCode()
            : vehicleOpt.map(Vehicle::getCode).orElse("UNKNOWN");
        String registrationNo = event.registrationNo() != null
            ? event.registrationNo()
            : vehicleOpt.map(Vehicle::getRegistrationNo).orElse("UNKNOWN");

        UsagePurpose purpose = "TEST_DAY".equalsIgnoreCase(event.purpose())
            ? UsagePurpose.TEST_DAY
            : UsagePurpose.LESSON;

        VehicleUsageLog usageLog = VehicleUsageLog.builder()
            .vehicleId(event.vehicleId())
            .vehicleCode(vehicleCode)
            .registrationNo(registrationNo)
            .purpose(purpose)
            .fromAt(event.fromAt())
            .lessonId(event.lessonId())
            .lessonNo(event.lessonNo())
            .instructorId(event.instructorId())
            .instructorName(event.instructorName())
            .learnerId(event.learnerId())
            .learnerName(event.learnerName())
            .startKm(event.startKm())
            .build();
        usageLog.setCreatedByEmail("system@firstgear.local");

        usageLogRepository.save(usageLog);
        trafficFineService.retraceUnmatchedFinesInWindow(event.vehicleId(), event.fromAt(), null);
        log.info("Opened vehicle usage log for lessonNo={} vehicle={}", event.lessonNo(), vehicleCode);
    }

    /**
     * Rule 9: LessonClosed closes an existing usage log row.
     * A lesson that never started creates no row.
     */
    @EventListener
    public void onLessonClosed(LessonClosed event) {
        if (event.lessonId() == null) {
            return;
        }
        Optional<VehicleUsageLog> usageOpt = usageLogRepository.findByLessonId(event.lessonId());
        if (usageOpt.isEmpty()) {
            log.debug("No open usage log for lessonId={} (lesson never started); skipping", event.lessonId());
            return;
        }

        VehicleUsageLog usageLog = usageOpt.get();
        if (usageLog.getToAt() != null) {
            log.debug("Usage log for lessonId={} is already closed, skipping duplicate LessonClosed", event.lessonId());
            return;
        }

        // toAt is when the lesson ended. closedAt is when the instructor filled in the form, possibly hours later, and
        // using it would make later fines point at this lesson.
        Instant endedAt = event.toAt() != null ? event.toAt() : event.closedAt();
        if (endedAt == null || endedAt.isBefore(usageLog.getFromAt())) {
            endedAt = event.closedAt() != null && !event.closedAt().isBefore(usageLog.getFromAt())
                ? event.closedAt()
                : usageLog.getFromAt();
        }
        usageLog.setToAt(endedAt);
        if (event.endKm() != null) {
            usageLog.setEndKm(event.endKm());
        }
        usageLogRepository.save(usageLog);
        trafficFineService.retraceUnmatchedFinesInWindow(usageLog.getVehicleId(), usageLog.getFromAt(), endedAt);

        LocalDate lessonDate = FleetTimeUtils.toBusinessDate(endedAt);
        vehicleRepository.findByIdForUpdate(usageLog.getVehicleId()).ifPresent(vehicle -> {
            vehicleService.raiseOdometer(vehicle, event.endKm(), lessonDate);
            fleetCostService.recordLessonClosedMetrics(
                vehicle.getId(),
                vehicle.getCode(),
                vehicle.getVehicleType().name(),
                lessonDate,
                "system@firstgear.local"
            );
        });

        log.info("Closed vehicle usage log for lessonNo={} vehicle={}", usageLog.getLessonNo(), usageLog.getVehicleCode());
    }

    @EventListener
    public void onLessonsReassigned(LessonsReassigned event) {
        if (event.breakdownId() == null) {
            log.debug("Ignoring LessonsReassigned without breakdownId for vehicleId={}", event.vehicleId());
            return;
        }
        breakdownService.updateReassignmentCounts(
            event.breakdownId(),
            event.lessonsAffected(),
            event.lessonsMoved(),
            event.lessonsPending()
        );
    }
}
