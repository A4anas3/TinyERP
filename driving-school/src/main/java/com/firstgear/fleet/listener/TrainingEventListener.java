package com.firstgear.fleet.listener;

import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.fleet.service.BreakdownService;
import com.firstgear.fleet.service.FleetCostService;
import com.firstgear.fleet.service.FleetTimeUtils;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.LessonStarted;
import com.firstgear.shared.event.LessonsReassigned;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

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
            .createdByEmail("system@firstgear.local")
            .build();

        usageLogRepository.save(usageLog);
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
        usageLog.setToAt(event.closedAt());
        if (event.endKm() != null) {
            usageLog.setEndKm(event.endKm());
        }
        usageLogRepository.save(usageLog);

        int kmDelta = 0;
        if (usageLog.getStartKm() != null && usageLog.getEndKm() != null && usageLog.getEndKm() > usageLog.getStartKm()) {
            kmDelta = usageLog.getEndKm() - usageLog.getStartKm();
        }

        Vehicle vehicle = vehicleRepository.findById(usageLog.getVehicleId()).orElse(null);
        if (vehicle != null) {
            if (event.endKm() != null && event.endKm() > vehicle.getOdometerKm()) {
                vehicle.setOdometerKm(event.endKm());
                vehicleRepository.save(vehicle);
            }
            LocalDate lessonDate = FleetTimeUtils.toBusinessDate(event.closedAt());
            fleetCostService.recordLessonClosedMetrics(
                vehicle.getId(),
                vehicle.getCode(),
                vehicle.getVehicleType().name(),
                lessonDate,
                kmDelta,
                "system@firstgear.local"
            );
        }

        log.info("Closed vehicle usage log for lessonNo={} vehicle={} kmDelta={}",
            usageLog.getLessonNo(), usageLog.getVehicleCode(), kmDelta);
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
