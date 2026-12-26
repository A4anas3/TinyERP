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
     * Adds {@code amountDelta} to the vehicle's monthly cost and publishes VehicleCostRecorded.
     *
     * @param newAmount absolute amount of the bill after this change; finance stores this value on the expense
     * @param deleted   true when the source bill itself was deleted
     */
    @Transactional
    public void recordCostDelta(
        Vehicle vehicle,
        String category,
        UUID sourceId,
        LocalDate occurredOn,
        BigDecimal amountDelta,
        BigDecimal newAmount,
        boolean deleted,
        int kmDelta,
        String description,
        String actorEmail
    ) {
        BigDecimal delta = amountDelta == null ? BigDecimal.ZERO : amountDelta;
        if (delta.compareTo(BigDecimal.ZERO) == 0 && kmDelta == 0) {
            return;
        }

        LocalDate month = FleetTimeUtils.monthStart(occurredOn);
        BigDecimal fuelDelta = CATEGORY_FUEL.equals(category) ? delta : BigDecimal.ZERO;
        BigDecimal serviceDelta = CATEGORY_SERVICE.equals(category) ? delta : BigDecimal.ZERO;
        BigDecimal paperDelta = CATEGORY_PAPER.equals(category) ? delta : BigDecimal.ZERO;
        BigDecimal fineDelta = CATEGORY_FINE.equals(category) ? delta : BigDecimal.ZERO;

        costRepository.addAtomicDelta(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getVehicleType().name(),
            month,
            fuelDelta,
            serviceDelta,
            paperDelta,
            fineDelta,
            delta,
            kmDelta,
            0,
            0,
            0,
            actorEmail
        );

        if (delta.compareTo(BigDecimal.ZERO) != 0) {
            eventPublisher.publishEvent(new VehicleCostRecorded(
                sourceId,
                vehicle.getId(),
                vehicle.getCode(),
                category,
                category + ":" + sourceId,
                occurredOn,
                delta,
                newAmount,
                description,
                deleted,
                Instant.now()
            ));
            log.debug("Recorded fleet cost delta vehicle={} category={} month={} delta={}",
                vehicle.getCode(), category, month, delta);
        }
    }

    @Transactional
    public void recordLessonClosedMetrics(
        UUID vehicleId,
        String vehicleCode,
        String vehicleType,
        LocalDate lessonDate,
        int kmDelta,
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
            Math.max(0, kmDelta),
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
