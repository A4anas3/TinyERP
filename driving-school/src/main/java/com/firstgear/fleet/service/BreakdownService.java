package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.ReportBreakdownRequest;
import com.firstgear.fleet.dto.request.ResolveBreakdownRequest;
import com.firstgear.fleet.dto.request.UpdateBreakdownRepairCostRequest;
import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.entity.Breakdown;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.mapper.BreakdownMapper;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.ServiceRecordRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.BreakdownReported;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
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
    public record ReportStatus(String breakdownNo, String vehicleCode, Instant reportedAt,
                               BreakdownStatus status, Integer lessonsMoved, Integer lessonsPending) {}

    @Transactional(readOnly = true)
    public java.util.List<ReportStatus> myReports() {
        String email = currentUserProvider.require().email();
        if (email == null || email.isBlank()) return java.util.List.of();
        return breakdownRepository.findTop20ByReportedByEmailIgnoreCaseOrderByReportedAtDesc(email)
                .stream().map(b -> new ReportStatus(b.getBreakdownNo(), b.getVehicleCode(),
                        b.getReportedAt(), b.getStatus(), b.getLessonsMoved(), b.getLessonsPending())).toList();
    }


    public static final String BREAKDOWN_SOURCE_PREFIX = "BREAKDOWN:";

    private final BreakdownRepository breakdownRepository;
    private final VehicleRepository vehicleRepository;
    private final ServiceRecordRepository serviceRecordRepository;
    private final VehicleUsageLogRepository usageLogRepository;
    private final VehicleService vehicleService;
    private final FleetCostService fleetCostService;
    private final SettingService settingService;
    private final NotificationService notificationService;
    private final BreakdownMapper breakdownMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public BreakdownResponse reportBreakdown(ReportBreakdownRequest request) {
        // Locked first: two people reporting the same car at once must both get the same open breakdown.
        Vehicle vehicle = vehicleService.lockEntity(request.vehicleId());
        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            throw new BadRequestException("VEHICLE_RETIRED", "Cannot report breakdown for a retired vehicle");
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
            settingService.getString("close_time", "20:00"),
            FleetTimeUtils.DEFAULT_CLOSE_TIME
        );
        CurrentUser actor = currentUserProvider.require();
        // F9: breakdowns reported at or after 19:00 IST immediately block until the next day's closing time
        Instant blockedUntil = request.blockedUntil() != null && actor.isStaffOrOwner()
            ? request.blockedUntil()
            : defaultBlockedUntil(now, closeTime);

        if (!blockedUntil.isAfter(now)) {
            blockedUntil = FleetTimeUtils.closingTimeOn(today.plusDays(1), closeTime);
        }

        // F30: verify lessonId against known usage logs for this vehicle; ignore if unknown
        UUID verifiedLessonId = verifyLessonForVehicle(request.lessonId(), vehicle.getId());

        // F8: take reporter name/email from login; keep typed values only for STAFF/OWNER
        String jwtName = FleetTimeUtils.blankToNull(currentJwtClaim("name"));
        String jwtPhone = FleetTimeUtils.blankToNull(currentJwtClaim("phone_number"));
        String reporterEmail = actor.email();
        String reporterName;
        String reporterPhone;
        if (actor.isStaffOrOwner()) {
            reporterName = FleetTimeUtils.blankToNull(request.reportedByName());
            if (reporterName == null) {
                reporterName = jwtName != null ? jwtName : reporterEmail;
            }
            reporterPhone = FleetTimeUtils.blankToNull(request.reportedByPhone());
        } else {
            reporterName = jwtName != null ? jwtName : reporterEmail;
            // Instructor phone lookup from Training is requested in wp3-report.md; fallback to JWT claim if present
            reporterPhone = jwtPhone;
        }

        String breakdownNo = String.format("BD-%d-%04d", today.getYear(), breakdownRepository.nextBreakdownSequence());

        Breakdown breakdown = Breakdown.builder()
            .breakdownNo(breakdownNo)
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .lessonId(verifiedLessonId)
            .reportedAt(now)
            .reportedByName(reporterName)
            .reportedByPhone(reporterPhone)
            .reportedByEmail(reporterEmail)
            .location(FleetTimeUtils.blankToNull(request.location()))
            .problem(request.problem().trim())
            .photoPath(FleetTimeUtils.blankToNull(request.photoPath()))
            .blockedUntil(blockedUntil)
            .status(BreakdownStatus.REPORTED)
            .lessonsAffected(0)
            .lessonsMoved(0)
            .lessonsPending(0)
            .build();
        breakdown.setCreatedByEmail(reporterEmail);

        Breakdown saved = breakdownRepository.saveAndFlush(breakdown);

        vehicle.setStatus(VehicleStatus.BREAKDOWN);
        vehicle.setBreakdownCount(vehicle.getBreakdownCount() + 1);
        vehicle.setStatusNote("Breakdown " + saved.getBreakdownNo() + ": " + saved.getProblem());
        vehicleRepository.save(vehicle);

        fleetCostService.recordBreakdownReported(vehicle, today, currentUserProvider.currentEmailOrNull());

        eventPublisher.publishEvent(new VehicleUnavailable(
            vehicle.getId(),
            vehicle.getCode(),
            BREAKDOWN_SOURCE_PREFIX + saved.getId(),
            "Breakdown " + saved.getBreakdownNo() + ": " + saved.getProblem(),
            saved.getReportedAt(),
            saved.getBlockedUntil()
        ));

        eventPublisher.publishEvent(new BreakdownReported(
            saved.getId(),
            saved.getBreakdownNo(),
            vehicle.getId(),
            vehicle.getCode(),
            saved.getLessonId(),
            saved.getReportedByName(),
            saved.getReportedByEmail(),
            saved.getProblem(),
            saved.getLocation(),
            saved.getReportedAt(),
            saved.getBlockedUntil()
        ));

        sendUrgentBreakdownAlerts(saved, vehicle);

        log.info("Reported breakdown no={} vehicle={} blockedUntil={}",
            saved.getBreakdownNo(), vehicle.getCode(), saved.getBlockedUntil());
        return breakdownMapper.toResponse(saved, true, "BREAKDOWN");
    }

    @Transactional(readOnly = true)
    public BreakdownResponse currentReport(UUID id) {
        Breakdown breakdown = findEntity(id);
        boolean open = breakdown.getStatus() != BreakdownStatus.RESOLVED;
        return breakdownMapper.toResponse(breakdown, open, open ? "BREAKDOWN" : null);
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
                // Lists read one table only; other blocks on the vehicle are shown on the vehicle itself.
                boolean open = breakdown.getStatus() != BreakdownStatus.RESOLVED;
                return breakdownMapper.toResponse(breakdown, open, open ? "BREAKDOWN" : null);
            });
        return PageResponse.from(page);
    }

    @Transactional
    public BreakdownResponse acknowledgeBreakdown(UUID breakdownId) {
        Breakdown breakdown = findEntity(breakdownId);
        if (breakdown.getStatus() == BreakdownStatus.RESOLVED) {
            throw new BadRequestException("BREAKDOWN_ALREADY_RESOLVED", "Breakdown is already resolved");
        }
        if (breakdown.getStatus() == BreakdownStatus.REPORTED) {
            breakdown.setStatus(BreakdownStatus.ACKNOWLEDGED);
            breakdown.setAcknowledgedByEmail(currentUserProvider.currentEmailOrNull());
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
            throw new BadRequestException("BREAKDOWN_ALREADY_RESOLVED", "Breakdown is already resolved");
        }
        breakdown.setStatus(BreakdownStatus.IN_REPAIR);
        if (breakdown.getAcknowledgedAt() == null) {
            breakdown.setAcknowledgedByEmail(currentUserProvider.currentEmailOrNull());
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

        Vehicle vehicle = vehicleService.lockEntity(breakdown.getVehicleId());
        if (request.repairCost() != null && request.repairCost().signum() > 0
            && serviceRecordRepository.sumCostByBreakdownId(breakdownId).signum() > 0) {
            throw new ConflictException("REPAIR_COST_ALREADY_RECORDED",
                "The repair is already billed on a service record for this breakdown");
        }

        Instant resolvedAt = request.resolvedAt() != null ? request.resolvedAt() : Instant.now();
        if (resolvedAt.isBefore(breakdown.getReportedAt())) {
            resolvedAt = Instant.now();
        }
        int downtimeMinutes = (int) Math.max(0, Duration.between(breakdown.getReportedAt(), resolvedAt).toMinutes());

        breakdown.setStatus(BreakdownStatus.RESOLVED);
        breakdown.setResolvedAt(resolvedAt);
        breakdown.setDowntimeMinutes(downtimeMinutes);
        breakdown.setResolveNote(FleetTimeUtils.blankToNull(request.note()));
        if (request.repairCost() != null) {
            breakdown.setRepairCost(request.repairCost());
        }
        Breakdown saved = breakdownRepository.saveAndFlush(breakdown);

        LocalDate resolvedDate = FleetTimeUtils.toBusinessDate(resolvedAt);
        fleetCostService.recordBreakdownDowntime(vehicle, resolvedDate, downtimeMinutes, currentUserProvider.currentEmailOrNull());

        if (request.repairCost() != null && request.repairCost().compareTo(BigDecimal.ZERO) > 0) {
            fleetCostService.recordCost(
                vehicle,
                FleetCostService.CATEGORY_SERVICE,
                saved.getId(),
                null,
                new FleetCostService.CostLine(resolvedDate, request.repairCost()),
                "Breakdown repair cost for " + saved.getBreakdownNo() + " (" + vehicle.getCode() + ")",
                currentUserProvider.currentEmailOrNull()
            );
        }

        // Remove ONLY the BREAKDOWN:{id} block. Other blocks (e.g. INSURANCE:{vehicleId}, IN_SERVICE) stay!
        eventPublisher.publishEvent(new VehicleAvailableAgain(
            vehicle.getId(),
            vehicle.getCode(),
            BREAKDOWN_SOURCE_PREFIX + saved.getId(),
            resolvedAt
        ));

        LocalDate today = FleetTimeUtils.today();
        boolean insuranceExpired = VehicleService.isInsuranceMissingOrExpired(vehicle, today);
        boolean inGarage = serviceRecordRepository.existsByVehicleIdAndStatus(vehicle.getId(), ServiceStatus.IN_GARAGE);

        if (inGarage) {
            vehicle.setStatus(VehicleStatus.IN_SERVICE);
            vehicle.setStatusNote("Still in garage for service after breakdown " + saved.getBreakdownNo());
        } else {
            vehicle.setStatus(VehicleStatus.AVAILABLE);
            if (insuranceExpired) {
                vehicle.setStatusNote(vehicle.getInsuranceExpiresOn() == null
                    ? "Insurance missing (vehicle remains blocked)"
                    : "Insurance expired on " + vehicle.getInsuranceExpiresOn() + " (vehicle remains blocked)");
            } else {
                vehicle.setStatusNote(null);
            }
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

        log.info("Resolved breakdown no={} vehicle={} downtimeMin={} remainingBlock={} note={}",
            saved.getBreakdownNo(), vehicle.getCode(), downtimeMinutes, remainingReason,
            saved.getResolveNote());
        return breakdownMapper.toResponse(saved, remainingReason != null, remainingReason);
    }

    /**
     * F17: Allows OWNER and STAFF to correct a breakdown repair cost and publishes VehicleCostRecorded.
     */
    @Transactional
    public BreakdownResponse updateRepairCost(UUID breakdownId, UpdateBreakdownRepairCostRequest request) {
        Breakdown breakdown = findEntity(breakdownId);
        if (!Objects.equals(breakdown.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Breakdown was modified by another user. Please refresh and retry.");
        }
        if (serviceRecordRepository.sumCostByBreakdownId(breakdownId).signum() > 0) {
            throw new ConflictException("REPAIR_COST_ALREADY_RECORDED",
                "The repair is already billed on a service record; correct the cost on that service record");
        }

        Vehicle vehicle = vehicleService.lockEntity(breakdown.getVehicleId());
        Instant costAt = breakdown.getResolvedAt() != null ? breakdown.getResolvedAt() : breakdown.getReportedAt();
        LocalDate costDate = FleetTimeUtils.toBusinessDate(costAt);
        BigDecimal oldCost = breakdown.getRepairCost();
        BigDecimal newCost = request.repairCost();

        breakdown.setRepairCost(newCost);
        if (request.note() != null) {
            breakdown.setResolveNote(FleetTimeUtils.blankToNull(request.note()));
        }
        Breakdown saved = breakdownRepository.saveAndFlush(breakdown);

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_SERVICE,
            saved.getId(),
            oldCost == null ? null : new FleetCostService.CostLine(costDate, oldCost),
            newCost == null ? null : new FleetCostService.CostLine(costDate, newCost),
            "Corrected breakdown repair cost for " + saved.getBreakdownNo() + " (" + vehicle.getCode() + ")",
            currentUserProvider.currentEmailOrNull()
        );
        log.info("Updated repair cost for breakdown no={} vehicle={} {} -> {}",
            saved.getBreakdownNo(), vehicle.getCode(), oldCost, newCost);
        return toResponseWithBlockState(saved, vehicle);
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
        String alertPhone = FleetTimeUtils.blankToNull(settingService.getString("breakdown_alert_phone", ""));
        String alertEmail = FleetTimeUtils.blankToNull(settingService.getString("breakdown_alert_email", ""));
        String title = "URGENT Breakdown: " + vehicle.getCode() + " (" + breakdown.getBreakdownNo() + ")";
        String body = String.format(
            "Vehicle %s (%s) reported a breakdown at %s. Problem: %s. Blocked until %s.",
            vehicle.getCode(),
            vehicle.getRegistrationNo(),
            breakdown.getLocation() != null ? breakdown.getLocation() : "unknown location",
            breakdown.getProblem(),
            breakdown.getBlockedUntil()
        );

        notificationService.enqueue(new NotificationService.EnqueueCommand(
            NotificationChannel.IN_APP,
            "STAFF",
            "Fleet Desk",
            null,
            null,
            "BREAKDOWN_REPORTED",
            title,
            body,
            NotificationPriority.URGENT,
            "BREAKDOWN",
            breakdown.getId(),
            "BREAKDOWN_INAPP:" + breakdown.getId(),
            null
        ));

        if (alertEmail != null) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.EMAIL,
                "STAFF",
                "Breakdown Contact",
                alertPhone,
                alertEmail,
                "BREAKDOWN_REPORTED",
                title,
                body,
                NotificationPriority.URGENT,
                "BREAKDOWN",
                breakdown.getId(),
                "BREAKDOWN_EMAIL:" + breakdown.getId(),
                null
            ));
        }
        if (alertPhone != null) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.SMS,
                "STAFF",
                "Breakdown Contact",
                alertPhone,
                alertEmail,
                "BREAKDOWN_REPORTED",
                title,
                body,
                NotificationPriority.URGENT,
                "BREAKDOWN",
                breakdown.getId(),
                "BREAKDOWN_SMS:" + breakdown.getId(),
                null
            ));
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

    public static Instant defaultBlockedUntil(Instant reportedAt, LocalTime closeTime) {
        LocalDate date = FleetTimeUtils.toBusinessDate(reportedAt);
        LocalTime localTime = reportedAt.atZone(FleetTimeUtils.BUSINESS_ZONE).toLocalTime();
        LocalDate blockDate = !localTime.isBefore(LocalTime.of(19, 0)) ? date.plusDays(1) : date;
        return FleetTimeUtils.closingTimeOn(blockDate, closeTime);
    }

    private UUID verifyLessonForVehicle(UUID lessonId, UUID vehicleId) {
        if (lessonId == null) {
            return null;
        }
        Optional<VehicleUsageLog> usageOpt = usageLogRepository.findByLessonId(lessonId);
        if (usageOpt.isEmpty()) {
            log.warn("Ignoring unverified lessonId={} on breakdown report for vehicleId={}", lessonId, vehicleId);
            return null;
        }
        if (!usageOpt.get().getVehicleId().equals(vehicleId)) {
            throw new BadRequestException("LESSON_VEHICLE_MISMATCH",
                "The specified lesson does not belong to this vehicle");
        }
        return lessonId;
    }

    private String currentJwtClaim(String claimName) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof Jwt jwt)) {
            return null;
        }
        return jwt.getClaimAsString(claimName);
    }
}
