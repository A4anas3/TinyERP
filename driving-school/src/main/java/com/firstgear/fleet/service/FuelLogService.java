package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.AddFuelRequest;
import com.firstgear.fleet.dto.request.UpdateFuelRequest;
import com.firstgear.fleet.dto.response.FuelResponse;
import com.firstgear.fleet.entity.FuelLog;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.mapper.FuelLogMapper;
import com.firstgear.fleet.repository.FuelLogRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class FuelLogService {

    private final FuelLogRepository fuelLogRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleService vehicleService;
    private final FleetCostService fleetCostService;
    private final FuelLogMapper fuelLogMapper;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public FuelResponse addFuel(UUID vehicleId, AddFuelRequest request) {
        // Locked first: two receipts saved at the same moment must both be counted.
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        boolean lateReceipt = request.odometerKm() < vehicle.getOdometerKm()
            && fuelLogRepository.existsByVehicleIdAndFilledAtGreaterThanEqualAndOdometerKmGreaterThanEqual(
                vehicleId, request.filledAt(), request.odometerKm());
        if (!lateReceipt) {
            vehicleService.advanceOdometer(vehicle, request.odometerKm());
        }

        Optional<FuelLog> previousLog = fuelLogRepository
            .findFirstByVehicleIdAndFilledAtLessThanEqualOrderByFilledAtDescCreatedAtDesc(
                vehicleId, request.filledAt()
            );
        Integer kmSinceLast = previousLog
            .map(prev -> Math.max(0, request.odometerKm() - prev.getOdometerKm()))
            .orElse(null);

        FuelLog fuelLog = FuelLog.builder()
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .filledAt(request.filledAt())
            .quantity(request.quantity())
            .quantityUnit(request.quantityUnit())
            .amount(request.amount())
            .odometerKm(request.odometerKm())
            .kmSinceLast(kmSinceLast)
            .filledByName(FleetTimeUtils.blankToNull(request.filledByName()))
            .filledByEmail(currentUserProvider.currentEmailOrNull())
            .receiptPath(FleetTimeUtils.blankToNull(request.receiptPath()))
            .build();
        fuelLog.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        FuelLog saved = fuelLogRepository.saveAndFlush(fuelLog);
        recalculateNextKmSinceLast(vehicleId, saved.getId(), saved.getFilledAt(), saved.getCreatedAt());

        LocalDate filledDate = FleetTimeUtils.toBusinessDate(saved.getFilledAt());
        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FUEL,
            saved.getId(),
            null,
            new FleetCostService.CostLine(filledDate, saved.getAmount()),
            String.format("Fuel fill %s %s for %s", saved.getQuantity(), saved.getQuantityUnit(), vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );

        log.info("Added fuel log id={} vehicle={} amount={} odo={}",
            saved.getId(), vehicle.getCode(), saved.getAmount(), saved.getOdometerKm());
        return fuelLogMapper.toResponse(saved);
    }

    @Transactional
    public FuelResponse updateFuel(UUID vehicleId, UUID fuelId, UpdateFuelRequest request) {
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        FuelLog fuelLog = fuelLogRepository.findByIdAndVehicleId(fuelId, vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException("FUEL_LOG_NOT_FOUND", "Fuel log not found: " + fuelId));

        if (!Objects.equals(fuelLog.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Fuel log was modified by another user. Please refresh and retry.");
        }

        BigDecimal oldAmount = fuelLog.getAmount();
        Instant oldFilledAt = fuelLog.getFilledAt();
        Instant createdAt = fuelLog.getCreatedAt();
        LocalDate oldDate = FleetTimeUtils.toBusinessDate(oldFilledAt);

        Optional<FuelLog> previousLog = fuelLogRepository
            .findFirstByVehicleIdAndIdNotAndFilledAtLessThanEqualOrderByFilledAtDescCreatedAtDesc(
                vehicleId, fuelId, request.filledAt()
            );
        Integer newKmSinceLast = previousLog
            .map(prev -> Math.max(0, request.odometerKm() - prev.getOdometerKm()))
            .orElse(null);

        fuelLog.setFilledAt(request.filledAt());
        fuelLog.setQuantity(request.quantity());
        fuelLog.setQuantityUnit(request.quantityUnit());
        fuelLog.setAmount(request.amount());
        fuelLog.setOdometerKm(request.odometerKm());
        fuelLog.setKmSinceLast(newKmSinceLast);
        fuelLog.setFilledByName(FleetTimeUtils.blankToNull(request.filledByName()));
        fuelLog.setReceiptPath(FleetTimeUtils.blankToNull(request.receiptPath()));

        FuelLog saved = fuelLogRepository.saveAndFlush(fuelLog);
        // F27: recalculate "km since last" on the next receipt at both old and new chronological positions
        recalculateNextKmSinceLast(vehicleId, saved.getId(), oldFilledAt, createdAt);
        if (!oldFilledAt.equals(saved.getFilledAt())) {
            recalculateNextKmSinceLast(vehicleId, saved.getId(), saved.getFilledAt(), saved.getCreatedAt());
        }

        LocalDate newDate = FleetTimeUtils.toBusinessDate(saved.getFilledAt());
        vehicleService.raiseOdometer(vehicle, request.odometerKm(), newDate);

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FUEL,
            saved.getId(),
            new FleetCostService.CostLine(oldDate, oldAmount),
            new FleetCostService.CostLine(newDate, saved.getAmount()),
            String.format("Corrected fuel bill for %s (%s -> %s)", vehicle.getCode(), oldAmount, saved.getAmount()),
            currentUserProvider.currentEmailOrNull()
        );

        log.info("Updated fuel log id={} vehicle={} amount={}->{}",
            saved.getId(), vehicle.getCode(), oldAmount, saved.getAmount());
        return fuelLogMapper.toResponse(saved);
    }

    @Transactional
    public void deleteFuel(UUID vehicleId, UUID fuelId) {
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        FuelLog fuelLog = fuelLogRepository.findByIdAndVehicleId(fuelId, vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException("FUEL_LOG_NOT_FOUND", "Fuel log not found: " + fuelId));

        BigDecimal oldAmount = fuelLog.getAmount();
        Instant oldFilledAt = fuelLog.getFilledAt();
        Instant oldCreatedAt = fuelLog.getCreatedAt();
        LocalDate oldDate = FleetTimeUtils.toBusinessDate(oldFilledAt);

        fuelLogRepository.delete(fuelLog);
        fuelLogRepository.flush();
        recalculateNextKmSinceLast(vehicleId, fuelId, oldFilledAt, oldCreatedAt);

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FUEL,
            fuelId,
            new FleetCostService.CostLine(oldDate, oldAmount),
            null,
            String.format("Deleted fuel bill for %s", vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );

        log.info("Deleted fuel log id={} vehicle={} amount={}", fuelId, vehicle.getCode(), oldAmount);
    }

    @Transactional(readOnly = true)
    public PageResponse<FuelResponse> listFuel(
        UUID vehicleId,
        Instant fromAt,
        Instant toAt,
        Pageable pageable
    ) {
        if (!vehicleRepository.existsById(vehicleId)) {
            throw new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId);
        }
        Page<FuelResponse> page = fuelLogRepository
            .findFiltered(vehicleId, fromAt, toAt, pageable)
            .map(fuelLogMapper::toResponse);
        return PageResponse.from(page);
    }

    private void recalculateNextKmSinceLast(UUID vehicleId, UUID excludedId, Instant filledAt, Instant createdAt) {
        if (filledAt == null || createdAt == null) {
            return;
        }
        List<FuelLog> nextList = fuelLogRepository.findNextAfter(
            vehicleId, excludedId, filledAt, createdAt, PageRequest.of(0, 1)
        );
        if (nextList.isEmpty()) {
            return;
        }
        FuelLog next = nextList.get(0);
        Optional<FuelLog> prevOpt = fuelLogRepository
            .findFirstByVehicleIdAndIdNotAndFilledAtLessThanEqualOrderByFilledAtDescCreatedAtDesc(
                vehicleId, next.getId(), next.getFilledAt()
            );
        Integer updatedKmSinceLast = prevOpt
            .map(prev -> Math.max(0, next.getOdometerKm() - prev.getOdometerKm()))
            .orElse(null);
        if (!Objects.equals(next.getKmSinceLast(), updatedKmSinceLast)) {
            next.setKmSinceLast(updatedKmSinceLast);
            fuelLogRepository.save(next);
        }
    }
}
