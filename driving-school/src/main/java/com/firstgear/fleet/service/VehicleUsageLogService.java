package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.AddUsageRequest;
import com.firstgear.fleet.dto.response.NearbyTripResponse;
import com.firstgear.fleet.dto.response.UsageResponse;
import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.mapper.VehicleUsageLogMapper;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.BadRequestException;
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

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class VehicleUsageLogService {

    private static final Instant OPEN_END_BOUND = Instant.parse("9999-12-31T23:59:59Z");

    private final VehicleUsageLogRepository usageLogRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleService vehicleService;
    private final TrafficFineService trafficFineService;
    private final VehicleUsageLogMapper usageLogMapper;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public UsageResponse addManualUsage(UUID vehicleId, AddUsageRequest request) {
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        if (request.toAt() != null && request.toAt().isBefore(request.fromAt())) {
            throw new BadRequestException("INVALID_TIME_RANGE", "End time cannot be before start time");
        }
        if (request.startKm() != null && request.endKm() != null && request.endKm() < request.startKm()) {
            throw new BadRequestException("INVALID_ODOMETER", "End odometer cannot be less than start odometer");
        }
        // F26: refuse overlapping hand-typed trips (DB exclusion constraint in V9 also guards concurrency)
        Instant endBound = request.toAt() != null ? request.toAt() : OPEN_END_BOUND;
        if (endBound.isAfter(request.fromAt())
            && usageLogRepository.existsOverlappingManualTrip(vehicleId, request.fromAt(), endBound)) {
            throw new ConflictException("TRIP_OVERLAP",
                "This manual trip overlaps with another manual trip for the same vehicle");
        }

        VehicleUsageLog usageLog = VehicleUsageLog.builder()
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .registrationNo(vehicle.getRegistrationNo())
            .purpose(request.purpose())
            .fromAt(request.fromAt())
            .toAt(request.toAt())
            .otherDriverName(FleetTimeUtils.blankToNull(request.otherDriverName()))
            .startKm(request.startKm())
            .endKm(request.endKm())
            .build();
        usageLog.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        VehicleUsageLog saved = usageLogRepository.save(usageLog);

        // Advance vehicle odometer only if higher (never goes down)
        Integer highestKm = request.endKm() != null ? request.endKm() : request.startKm();
        vehicleService.raiseOdometer(vehicle, highestKm, FleetTimeUtils.toBusinessDate(request.fromAt()));

        // F14: retrace unmatched fines that fall inside this newly added trip window
        int retraced = trafficFineService.retraceUnmatchedFinesInWindow(
            vehicle.getId(), saved.getFromAt(), saved.getToAt());
        if (retraced > 0) {
            log.info("Auto-retraced {} unmatched fine(s) for vehicle={} after adding usage trip",
                retraced, vehicle.getCode());
        }

        log.info("Added manual usage log id={} vehicle={} purpose={}", saved.getId(), vehicle.getCode(), saved.getPurpose());
        return usageLogMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<UsageResponse> listUsage(
        UUID vehicleId,
        UsagePurpose purpose,
        Instant fromAt,
        Instant toAt,
        Pageable pageable
    ) {
        if (!vehicleRepository.existsById(vehicleId)) {
            throw new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId);
        }
        Page<UsageResponse> page = usageLogRepository
            .findFiltered(vehicleId, purpose, fromAt, toAt, pageable)
            .map(usageLogMapper::toResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public List<VehicleUsageLog> findMatchingTrips(UUID vehicleId, Instant offenceAt) {
        return usageLogRepository.findMatchingByTimeWindow(vehicleId, offenceAt, Instant.now());
    }

    @Transactional(readOnly = true)
    public String findOtherDriverName(UUID usageLogId) {
        return usageLogRepository.findById(usageLogId)
            .map(VehicleUsageLog::getOtherDriverName)
            .orElse(null);
    }

    @Transactional(readOnly = true)
    public List<NearbyTripResponse> findNearbyTrips(UUID vehicleId, Instant offenceAt) {
        Pageable limitOne = PageRequest.of(0, 1);
        List<NearbyTripResponse> nearby = new ArrayList<>();

        List<VehicleUsageLog> before = usageLogRepository.findTripsBefore(vehicleId, offenceAt, limitOne);
        for (VehicleUsageLog logRow : before) {
            nearby.add(usageLogMapper.toNearbyTrip(logRow, "BEFORE"));
        }
        List<VehicleUsageLog> after = usageLogRepository.findTripsAfter(vehicleId, offenceAt, limitOne);
        for (VehicleUsageLog logRow : after) {
            nearby.add(usageLogMapper.toNearbyTrip(logRow, "AFTER"));
        }
        return nearby;
    }
}
