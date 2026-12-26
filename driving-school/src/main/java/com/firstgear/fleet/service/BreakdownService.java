package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.ReportBreakdownRequest;
import com.firstgear.fleet.dto.request.ResolveBreakdownRequest;
import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.entity.Breakdown;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.mapper.BreakdownMapper;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.ServiceRecordRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.dto.PageResponse;
import com.firstgear.shared.event.BreakdownReported;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.exception.BusinessRuleException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class BreakdownService {

    public static final String BREAKDOWN_SOURCE_PREFIX = "BREAKDOWN:";

    private final BreakdownRepository breakdownRepository;
    private final VehicleRepository vehicleRepository;
    private final ServiceRecordRepository serviceRecordRepository;
    private final VehicleService vehicleService;
    private final FleetCostService fleetCostService;
    private final SettingService settingService;
    private final NotificationService notificationService;
    private final BreakdownMapper breakdownMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUser currentUser;

    @Transactional
    public BreakdownResponse reportBreakdown(ReportBreakdownRequest request) {
        Vehicle vehicle = vehicleService.findEntity(request.vehicleId());
        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            throw new BusinessRuleException("VEHICLE_RETIRED", "Cannot report breakdown for a retired vehicle");
        }

        // Idempotent rule (Test 4): reporting twice for same vehicle returns existing open breakdown
        Optional<Breakdown> existingOpen = breakdownRepository
            .findFirstByVehicleIdAndStatusNot(vehicle.getId(), BreakdownStatus.RESOLVED);
        if (existingOpen.isPresent()) {
            log.info("Returning existing open breakdown={} for vehicle={}",
                existingOpen.get().getBreakdownNo(), vehicle.getCode());
            return toResponseWithBlockState(existingOpen.get(), vehicle);
        }

        Instant now = Instant.now();
        LocalDate today = FleetTimeUtils.toBusinessDate(now);
        LocalTime closeTime = FleetTimeUtils.parseTime(
            settingService.getValue("close_time", "20:00"),
            FleetTimeUtils.DEFAULT_CLOSE_TIME
        );
        Instant blockedUntil = request.blockedUntil() != null
            && ("OWNER".equals(currentUser.role()) || "STAFF".equals(currentUser.role()))
            ? request.blockedUntil()
            : FleetTimeUtils.closingTimeOn(today, closeTime);

        if (!blockedUntil.isAfter(now)) {
            blockedUntil = FleetTimeUtils.closingTimeOn(today.plusDays(1), closeTime);
        }

        String breakdownNo = String.format("BD-%d-%04d", today.getYear(), breakdownRepository.nextBreakdownSequence());

        Breakdown breakdown = Breakdown.builder()
            .breakdownNo(breakdownNo)
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .lessonId(request.lessonId())
            .reportedAt(now)
            .reportedByName(FleetTimeUtils.blankToNull(request.reportedByName()))
            .reportedByPhone(FleetTimeUtils.blankToNull(request.reportedByPhone()))
            .reportedByEmail(currentUser.email())
            .location(FleetTimeUtils.blankToNull(request.location()))
            .problem(request.problem().trim())
            .photoPath(FleetTimeUtils.blankToNull(request.photoPath()))
            .blockedUntil(blockedUntil)
            .status(BreakdownStatus.REPORTED)
            .lessonsAffected(0)
            .lessonsMoved(0)
            .lessonsPending(0)
            .createdByEmail(currentUser.email())
            .build();

        Breakdown saved;
        try {
            saved = breakdownRepository.saveAndFlush(breakdown);
        } catch (DataIntegrityViolationException ex) {
            return breakdownRepository.findFirstByVehicleIdAndStatusNot(vehicle.getId(), BreakdownStatus.RESOLVED)
                .map(open -> toResponseWithBlockState(open, vehicle))
                .orElseThrow(() -> ex);
        }

        vehicle.setStatus(VehicleStatus.BREAKDOWN);
        vehicle.setBreakdownCount(vehicle.getBreakdownCount() + 1);
        vehicle.setStatusNote("Breakdown " + saved.getBreakdownNo() + ": " + saved.getProblem());
        vehicleRepository.save(vehicle);

        fleetCostService.recordBreakdownReported(vehicle, today, currentUser.email());

        eventPublisher.publishEvent(new VehicleUnavailable(
            vehicle.getId(),
            vehicle.getCode(),
            BREAKDOWN_SOURCE_PREFIX + saved.getId(),
            "BREAKDOWN",
            saved.getReportedAt(),
            saved.getBlockedUntil(),
            "Breakdown " + saved.getBreakdownNo() + ": " + saved.getProblem()
        ));

        eventPublisher.publishEvent(new BreakdownReported(
            saved.getId(),
            saved.getBreakdownNo(),
            vehicle.getId(),
            vehicle.getCode(),
            saved.getReportedAt(),
            saved.getProblem(),
            saved.getLocation()
        ));

        sendUrgentBreakdownAlerts(saved, vehicle);

        log.info("Reported breakdown no={} vehicle={} blockedUntil={}",
            saved.getBreakdownNo(), vehicle.getCode(), saved.getBlockedUntil());
        return breakdownMapper.toResponse(saved, true, "BREAKDOWN");
    }

    @Transactional(readOnly = true)
    public PageResponse<BreakdownResponse> listBreakdowns(
        UUID vehicleId,
        BreakdownStatus status,
        Pageable pageable
    ) {
        Page<BreakdownResponse> page = breakdownRepository
            .findFiltered(vehicleId, status, pageable)
            .map(breakdown -> {
                Vehicle vehicle = vehicleRepository.findById(breakdown.getVehicleId()).orElse(null);
                return vehicle == null
                    ? breakdownMapper.toResponse(breakdown)
                    : toResponseWithBlockState(breakdown, vehicle);
            });
        return PageResponse.from(page);
    }

    @Transactional
    public BreakdownResponse acknowledgeBreakdown(UUID breakdownId) {
        Breakdown breakdown = findEntity(breakdownId);
        if (breakdown.getStatus() == BreakdownStatus.RESOLVED) {
            throw new BusinessRuleException("BREAKDOWN_ALREADY_RESOLVED", "Breakdown is already resolved");
        }
        if (breakdown.getStatus() == BreakdownStatus.REPORTED) {
            breakdown.setStatus(BreakdownStatus.ACKNOWLEDGED);
            breakdown.setAcknowledgedByEmail(currentUser.email());
            breakdown.setAcknowledgedAt(Instant.now());
            breakdown = breakdownRepository.save(breakdown);
        }
        Vehicle vehicle = vehicleService.findEntity(breakdown.getVehicleId());
        return toResponseWithBlockState(breakdown, vehicle);
    }

    @Transactional
    public BreakdownResponse markInRepair(UUID breakdownId) {
        Breakdown breakdown = findEntity(breakdownId);
        if (breakdown.getStatus() == BreakdownStatus.RESOLVED) {
            throw new BusinessRuleException("BREAKDOWN_ALREADY_RESOLVED", "Breakdown is already resolved");
        }
        breakdown.setStatus(BreakdownStatus.IN_REPAIR);
        if (breakdown.getAcknowledgedAt() == null) {
            breakdown.setAcknowledgedByEmail(currentUser.email());
            breakdown.setAcknowledgedAt(Instant.now());
        }
        breakdown = breakdownRepository.save(breakdown);
        Vehicle vehicle = vehicleService.findEntity(breakdown.getVehicleId());
        return toResponseWithBlockState(breakdown, vehicle);
    }

    @Transactional
    public BreakdownResponse resolveBreakdown(UUID breakdownId, ResolveBreakdownRequest request) {
        Breakdown breakdown = findEntity(breakdownId);
        if (!Objects.equals(breakdown.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Breakdown was modified by another user. Please refresh and retry.");
        }
        if (breakdown.getStatus() == BreakdownStatus.RESOLVED) {
            Vehicle vehicle = vehicleService.findEntity(breakdown.getVehicleId());
            return toResponseWithBlockState(breakdown, vehicle);
        }

        Vehicle vehicle = vehicleService.findEntity(breakdown.getVehicleId());
        Instant resolvedAt = request.resolvedAt() != null ? request.resolvedAt() : Instant.now();
        if (resolvedAt.isBefore(breakdown.getReportedAt())) {
            resolvedAt = Instant.now();
        }
        int downtimeMinutes = (int) Math.max(0, Duration.between(breakdown.getReportedAt(), resolvedAt).toMinutes());

        breakdown.setStatus(BreakdownStatus.RESOLVED);
        breakdown.setResolvedAt(resolvedAt);
        breakdown.setDowntimeMinutes(downtimeMinutes);
        if (request.repairCost() != null) {
            breakdown.setRepairCost(request.repairCost());
        }
        Breakdown saved = breakdownRepository.save(breakdown);

        LocalDate resolvedDate = FleetTimeUtils.toBusinessDate(resolvedAt);
        fleetCostService.recordBreakdownDowntime(vehicle, resolvedDate, downtimeMinutes, currentUser.email());

        if (request.repairCost() != null && request.repairCost().compareTo(BigDecimal.ZERO) > 0) {
            fleetCostService.recordCostDelta(
                vehicle,
                FleetCostService.CATEGORY_SERVICE,
                saved.getId(),
                resolvedDate,
                request.repairCost(),
                0,
                "Breakdown repair cost for " + saved.getBreakdownNo() + " (" + vehicle.getCode() + ")",
                currentUser.email()
            );
        }

        // Remove ONLY the BREAKDOWN:{id} block. Other blocks (e.g. INSURANCE:{vehicleId}, IN_SERVICE) stay!
        eventPublisher.publishEvent(new VehicleAvailableAgain(
            vehicle.getId(),
            vehicle.getCode(),
            BREAKDOWN_SOURCE_PREFIX + saved.getId(),
            resolvedAt,
            request.note() != null && !request.note().isBlank()
                ? request.note().trim()
                : "Breakdown " + saved.getBreakdownNo() + " resolved"
        ));

        LocalDate today = FleetTimeUtils.today();
        boolean insuranceExpired = vehicle.getInsuranceExpiresOn() != null
            && vehicle.getInsuranceExpiresOn().isBefore(today);
        boolean inGarage = serviceRecordRepository.existsByVehicleIdAndStatus(vehicle.getId(), ServiceStatus.IN_GARAGE);

        if (inGarage) {
            vehicle.setStatus(VehicleStatus.IN_SERVICE);
            vehicle.setStatusNote("Still in garage for service after breakdown " + saved.getBreakdownNo());
        } else {
            vehicle.setStatus(VehicleStatus.AVAILABLE);
            vehicle.setStatusNote(insuranceExpired
                ? "Insurance expired on " + vehicle.getInsuranceExpiresOn() + " (vehicle remains blocked)"
                : null);
        }
        vehicleRepository.save(vehicle);

        String remainingReason = null;
        if (inGarage && insuranceExpired) {
            remainingReason = "IN_SERVICE,INSURANCE_EXPIRED";
        } else if (inGarage) {
            remainingReason = "IN_SERVICE";
        } else if (insuranceExpired) {
            remainingReason = "INSURANCE_EXPIRED";
        }

        log.info("Resolved breakdown no={} vehicle={} downtimeMin={} remainingBlock={}",
            saved.getBreakdownNo(), vehicle.getCode(), downtimeMinutes, remainingReason);
        return breakdownMapper.toResponse(saved, remainingReason != null, remainingReason);
    }

    @Transactional
    public void updateReassignmentCounts(UUID breakdownId, int affected, int moved, int pending) {
        breakdownRepository.findById(breakdownId).ifPresent(breakdown -> {
            breakdown.setLessonsAffected(Math.max(0, affected));
            breakdown.setLessonsMoved(Math.max(0, moved));
            breakdown.setLessonsPending(Math.max(0, pending));
            breakdownRepository.save(breakdown);
            log.info("Updated breakdown reassignment counts no={} affected={} moved={} pending={}",
                breakdown.getBreakdownNo(), affected, moved, pending);
        });
    }

    private void sendUrgentBreakdownAlerts(Breakdown breakdown, Vehicle vehicle) {
        String alertPhone = FleetTimeUtils.blankToNull(settingService.getValue("breakdown_alert_phone", ""));
        String alertEmail = FleetTimeUtils.blankToNull(settingService.getValue("breakdown_alert_email", ""));
        String title = "URGENT Breakdown: " + vehicle.getCode() + " (" + breakdown.getBreakdownNo() + ")";
        String body = String.format(
            "Vehicle %s (%s) reported a breakdown at %s. Problem: %s. Blocked until %s.",
            vehicle.getCode(),
            vehicle.getRegistrationNo(),
            breakdown.getLocation() != null ? breakdown.getLocation() : "unknown location",
            breakdown.getProblem(),
            breakdown.getBlockedUntil()
        );

        notificationService.queueUrgent(
            "IN_APP",
            "STAFF",
            "Fleet Desk",
            alertPhone,
            alertEmail,
            "BREAKDOWN_REPORTED",
            title,
            body,
            "BREAKDOWN",
            breakdown.getId(),
            "BREAKDOWN_INAPP:" + breakdown.getId()
        );

        if (alertEmail != null) {
            notificationService.queueUrgent(
                "EMAIL",
                "STAFF",
                "Breakdown Contact",
                alertPhone,
                alertEmail,
                "BREAKDOWN_REPORTED",
                title,
                body,
                "BREAKDOWN",
                breakdown.getId(),
                "BREAKDOWN_EMAIL:" + breakdown.getId()
            );
        }
        if (alertPhone != null) {
            notificationService.queueUrgent(
                "SMS",
                "STAFF",
                "Breakdown Contact",
                alertPhone,
                alertEmail,
                "BREAKDOWN_REPORTED",
                title,
                body,
                "BREAKDOWN",
                breakdown.getId(),
                "BREAKDOWN_SMS:" + breakdown.getId()
            );
        }
    }

    private BreakdownResponse toResponseWithBlockState(Breakdown breakdown, Vehicle vehicle) {
        List<String> blockReasons = vehicleService.computeActiveBlockReasons(vehicle);
        String joined = blockReasons.isEmpty() ? null : String.join(",", blockReasons);
        return breakdownMapper.toResponse(breakdown, !blockReasons.isEmpty(), joined);
    }

    private Breakdown findEntity(UUID breakdownId) {
        return breakdownRepository.findById(breakdownId)
            .orElseThrow(() -> new ResourceNotFoundException("BREAKDOWN_NOT_FOUND", "Breakdown not found: " + breakdownId));
    }
}
