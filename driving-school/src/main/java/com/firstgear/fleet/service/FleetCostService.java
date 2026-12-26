package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.response.VehicleCostResponse;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.mapper.VehicleMonthlyCostMapper;
import com.firstgear.fleet.repository.VehicleMonthlyCostRepository;
import com.firstgear.shared.event.VehicleCostRecorded;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class FleetCostService {

    public static final String CATEGORY_FUEL = "FUEL";
    public static final String CATEGORY_SERVICE = "SERVICE";
    public static final String CATEGORY_PAPER = "PAPER";
    public static final String CATEGORY_FINE = "FINE";

    private final VehicleMonthlyCostRepository costRepository;
    private final VehicleMonthlyCostMapper costMapper;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * What a bill counted for, and on which business date. Null means the bill did not exist.
     */
    public record CostLine(LocalDate costOn, BigDecimal amount) {
    }

    /**
     * Replaces what a bill contributed before with what it contributes now, and publishes VehicleCostRecorded so that
     * finance keeps exactly one expense per bill. Handles a new bill (before = null), a deleted one (after = null), a
     * corrected amount and a corrected date, including a move to another month.
     */
    @Transactional
    public void recordCost(
        Vehicle vehicle,
        String category,
        UUID sourceId,
        CostLine before,
        CostLine after,
        String description,
        String actorEmail
    ) {
        BigDecimal oldAmount = amountOf(before);
        BigDecimal newAmount = amountOf(after);
        boolean dateMoved = before != null && after != null && !before.costOn().equals(after.costOn());
        if (oldAmount.compareTo(newAmount) == 0 && (!dateMoved || newAmount.signum() == 0)) {
            return;
        }

        if (before != null && after != null
            && FleetTimeUtils.monthStart(before.costOn()).equals(FleetTimeUtils.monthStart(after.costOn()))) {
            addMonthlyCost(vehicle, category, after.costOn(), newAmount.subtract(oldAmount), actorEmail);
        } else {
            if (before != null) {
                addMonthlyCost(vehicle, category, before.costOn(), oldAmount.negate(), actorEmail);
            }
            if (after != null) {
                addMonthlyCost(vehicle, category, after.costOn(), newAmount, actorEmail);
            }
        }

        eventPublisher.publishEvent(new VehicleCostRecorded(
            sourceId,
            vehicle.getId(),
            vehicle.getCode(),
            category,
            category + ":" + sourceId,
            after != null ? after.costOn() : before.costOn(),
            newAmount.subtract(oldAmount),
            newAmount,
            description,
            after == null,
            Instant.now()
        ));
        log.debug("Recorded fleet cost vehicle={} category={} {} -> {}",
            vehicle.getCode(), category, oldAmount, newAmount);
    }

    private static BigDecimal amountOf(CostLine line) {
        return line == null || line.amount() == null ? BigDecimal.ZERO : line.amount();
    }

    private void addMonthlyCost(Vehicle vehicle, String category, LocalDate costOn, BigDecimal delta, String actorEmail) {
        if (delta.signum() == 0) {
            return;
        }
        costRepository.addAtomicDelta(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getVehicleType().name(),
            FleetTimeUtils.monthStart(costOn),
            CATEGORY_FUEL.equals(category) ? delta : BigDecimal.ZERO,
            CATEGORY_SERVICE.equals(category) ? delta : BigDecimal.ZERO,
            CATEGORY_PAPER.equals(category) ? delta : BigDecimal.ZERO,
            CATEGORY_FINE.equals(category) ? delta : BigDecimal.ZERO,
            delta,
            0,
            0,
            0,
            0,
            actorEmail
        );
    }

    /**
     * Kilometres come from the odometer moving, whoever reported the reading. Adding up fuel receipts and lessons
     * separately would count the same road twice.
     */
    @Transactional
    public void recordKmRun(Vehicle vehicle, LocalDate onDate, int kmDelta, String actorEmail) {
        if (kmDelta == 0) {
            return;
        }
        costRepository.addAtomicDelta(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getVehicleType().name(),
            FleetTimeUtils.monthStart(onDate),
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            kmDelta,
            0,
            0,
            0,
            actorEmail
        );
    }

    @Transactional
    public void recordLessonClosedMetrics(
        UUID vehicleId,
        String vehicleCode,
        String vehicleType,
        LocalDate lessonDate,
        String actorEmail
    ) {
        LocalDate month = FleetTimeUtils.monthStart(lessonDate);
        costRepository.addAtomicDelta(
            vehicleId,
            vehicleCode,
            vehicleType,
            month,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            0,
            1,
            0,
            0,
            actorEmail
        );
    }

    @Transactional
    public void recordBreakdownReported(Vehicle vehicle, LocalDate reportedDate, String actorEmail) {
        LocalDate month = FleetTimeUtils.monthStart(reportedDate);
        costRepository.addAtomicDelta(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getVehicleType().name(),
            month,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            0,
            0,
            1,
            0,
            actorEmail
        );
    }

    @Transactional
    public void recordBreakdownDowntime(
        Vehicle vehicle,
        LocalDate resolvedDate,
        int downtimeMinutes,
        String actorEmail
    ) {
        if (downtimeMinutes <= 0) {
            return;
        }
        LocalDate month = FleetTimeUtils.monthStart(resolvedDate);
        costRepository.addAtomicDelta(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getVehicleType().name(),
            month,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            0,
            0,
            0,
            downtimeMinutes,
            actorEmail
        );
    }

    @Transactional(readOnly = true)
    public List<VehicleCostResponse> getMonthlyCosts(LocalDate month) {
        LocalDate normalizedMonth = FleetTimeUtils.monthStart(month == null ? FleetTimeUtils.today() : month);
        return costRepository.findByMonthOrderByVehicleCodeAsc(normalizedMonth)
            .stream()
            .map(costMapper::toResponse)
            .toList();
    }
}
