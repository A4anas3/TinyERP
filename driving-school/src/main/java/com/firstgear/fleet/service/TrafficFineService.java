package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.AddFineRequest;
import com.firstgear.fleet.dto.request.ConfirmDriverRequest;
import com.firstgear.fleet.dto.request.PayFineRequest;
import com.firstgear.fleet.dto.request.UpdateFineRequest;
import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.dto.response.NearbyTripResponse;
import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.FineTraceStatus;
import com.firstgear.fleet.entity.TrafficFine;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.mapper.TrafficFineMapper;
import com.firstgear.fleet.mapper.VehicleUsageLogMapper;
import com.firstgear.fleet.repository.TrafficFineRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class TrafficFineService {

    private final TrafficFineRepository trafficFineRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleUsageLogRepository usageLogRepository;
    private final VehicleUsageLogMapper usageLogMapper;
    private final FleetCostService fleetCostService;
    private final TrafficFineMapper trafficFineMapper;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public FineResponse addFine(AddFineRequest request) {
        String challanNo = request.challanNo().trim().toUpperCase();
        if (trafficFineRepository.existsByChallanNoIgnoreCase(challanNo)) {
            throw new ConflictException("CHALLAN_EXISTS", "Traffic fine challan already exists: " + challanNo);
        }

        String normalizedRegNo = FleetTimeUtils.normalizeRegistrationNo(request.registrationNo());
        Vehicle vehicle = vehicleRepository.findByRegistrationNo(normalizedRegNo)
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_NOT_FOUND", "No vehicle found with registration number: " + normalizedRegNo));

        TrafficFine fine = TrafficFine.builder()
            .challanNo(challanNo)
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .registrationNo(vehicle.getRegistrationNo())
            .offence(request.offence().trim())
            .offenceAt(request.offenceAt())
            .location(FleetTimeUtils.blankToNull(request.location()))
            .amount(request.amount())
            .dueOn(request.dueOn())
            .traceStatus(FineTraceStatus.NOT_FOUND)
            .paymentStatus(FinePaymentStatus.UNPAID)
            .filePath(FleetTimeUtils.blankToNull(request.filePath()))
            .build();
        fine.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        List<NearbyTripResponse> candidates = applyTrace(fine);
        TrafficFine saved = trafficFineRepository.saveAndFlush(fine);

        LocalDate offenceDate = FleetTimeUtils.toBusinessDate(saved.getOffenceAt());
        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FINE,
            saved.getId(),
            null,
            new FleetCostService.CostLine(offenceDate, saved.getAmount()),
            String.format("Traffic fine challan %s for %s", saved.getChallanNo(), vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );

        log.info("Recorded traffic fine challan={} vehicle={} traceStatus={}",
            saved.getChallanNo(), vehicle.getCode(), saved.getTraceStatus());
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), candidates);
    }

    @Transactional
    public FineResponse updateFine(UUID fineId, UpdateFineRequest request) {
        TrafficFine fine = findEntity(fineId);
        if (!Objects.equals(fine.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Traffic fine was modified by another user. Please refresh and retry.");
        }
        Vehicle vehicle = vehicleRepository.findById(fine.getVehicleId())
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_NOT_FOUND", "Vehicle not found: " + fine.getVehicleId()));

        FleetCostService.CostLine costBefore = new FleetCostService.CostLine(
            FleetTimeUtils.toBusinessDate(fine.getOffenceAt()), fine.getAmount());
        boolean offenceTimeChanged = !Objects.equals(fine.getOffenceAt(), request.offenceAt());

        fine.setOffence(request.offence().trim());
        fine.setOffenceAt(request.offenceAt());
        fine.setLocation(FleetTimeUtils.blankToNull(request.location()));
        fine.setAmount(request.amount());
        fine.setDueOn(request.dueOn());
        if (request.filePath() != null) {
            fine.setFilePath(FleetTimeUtils.blankToNull(request.filePath()));
        }

        List<NearbyTripResponse> candidates = List.of();
        if (offenceTimeChanged && fine.getTraceStatus() != FineTraceStatus.CONFIRMED) {
            candidates = applyTrace(fine);
        }

        TrafficFine saved = trafficFineRepository.saveAndFlush(fine);
        FleetCostService.CostLine costAfter = new FleetCostService.CostLine(
            FleetTimeUtils.toBusinessDate(saved.getOffenceAt()), saved.getAmount());
        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FINE,
            saved.getId(),
            costBefore,
            costAfter,
            String.format("Updated traffic fine challan %s for %s", saved.getChallanNo(), vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), candidates);
    }

    @Transactional
    public void deleteFine(UUID fineId) {
        TrafficFine fine = findEntity(fineId);
        Vehicle vehicle = vehicleRepository.findById(fine.getVehicleId())
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_NOT_FOUND", "Vehicle not found: " + fine.getVehicleId()));
        FleetCostService.CostLine costBefore = new FleetCostService.CostLine(
            FleetTimeUtils.toBusinessDate(fine.getOffenceAt()), fine.getAmount());
        String challanNo = fine.getChallanNo();

        trafficFineRepository.delete(fine);
        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_FINE,
            fineId,
            costBefore,
            null,
            String.format("Deleted traffic fine challan %s for %s", challanNo, vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );
        log.info("Deleted traffic fine challan={} vehicle={}", challanNo, vehicle.getCode());
    }

    /**
     * F14: Re-runs usage log tracing for a fine that has not been manually confirmed.
     */
    @Transactional
    public FineResponse retraceFine(UUID fineId) {
        TrafficFine fine = findEntity(fineId);
        if (fine.getTraceStatus() == FineTraceStatus.CONFIRMED) {
            throw new ConflictException("FINE_ALREADY_CONFIRMED",
                "Cannot retrace a fine whose driver is already confirmed");
        }
        List<NearbyTripResponse> candidates = applyTrace(fine);
        TrafficFine saved = trafficFineRepository.saveAndFlush(fine);
        log.info("Retraced traffic fine challan={} traceStatus={}", saved.getChallanNo(), saved.getTraceStatus());
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), candidates);
    }

    /**
     * F14: Automatically re-traces NOT_FOUND fines when a new trip is logged or closed for a vehicle.
     */
    @Transactional
    public int retraceUnmatchedFinesInWindow(UUID vehicleId, Instant fromAt, Instant toAt) {
        if (vehicleId == null || fromAt == null) {
            return 0;
        }
        Instant effectiveTo = toAt != null ? toAt : Instant.now();
        if (effectiveTo.isBefore(fromAt)) {
            return 0;
        }
        List<TrafficFine> unmatched = trafficFineRepository
            .findUnmatchedForVehicleInWindow(vehicleId, fromAt, effectiveTo);
        int updated = 0;
        for (TrafficFine fine : unmatched) {
            applyTrace(fine);
            if (fine.getTraceStatus() == FineTraceStatus.MATCHED) {
                trafficFineRepository.save(fine);
                updated++;
            }
        }
        return updated;
    }

    @Transactional(readOnly = true)
    public PageResponse<FineResponse> listFines(
        UUID vehicleId,
        FineTraceStatus traceStatus,
        FinePaymentStatus paymentStatus,
        Pageable pageable
    ) {
        Page<FineResponse> page = trafficFineRepository
            .findFiltered(vehicleId, traceStatus, paymentStatus, pageable)
            // Lists read one table only; the nearby/candidate trips of an untraced fine are in its detail view.
            .map(fine -> trafficFineMapper.toResponse(fine, lessonDriver(fine), List.of()));
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public FineResponse getFine(UUID fineId) {
        TrafficFine fine = findEntity(fineId);
        List<NearbyTripResponse> nearby = List.of();
        if (fine.getTraceStatus() == FineTraceStatus.NOT_FOUND) {
            List<VehicleUsageLog> matches = usageLogRepository
                .findMatchingByTimeWindow(fine.getVehicleId(), fine.getOffenceAt(), Instant.now());
            if (matches.size() > 1) {
                // F26: ambiguous matches - show all candidates without picking one
                nearby = matches.stream()
                    .map(row -> usageLogMapper.toNearbyTrip(row, "MATCH"))
                    .toList();
            } else {
                nearby = findNearbyTrips(fine.getVehicleId(), fine.getOffenceAt());
            }
        }
        return trafficFineMapper.toResponse(fine, suggestedPerson(fine), nearby);
    }

    @Transactional
    public FineResponse confirmDriver(UUID fineId, ConfirmDriverRequest request) {
        TrafficFine fine = findEntity(fineId);
        if (!Objects.equals(fine.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Traffic fine was modified by another user. Please refresh and retry.");
        }

        fine.setDriverName(request.driverName().trim());
        fine.setTraceStatus(FineTraceStatus.CONFIRMED);
        fine.setConfirmedByEmail(currentUserProvider.currentEmailOrNull());
        fine.setConfirmNote(FleetTimeUtils.blankToNull(request.note()));

        TrafficFine saved = trafficFineRepository.saveAndFlush(fine);
        log.info("Confirmed driver for challan={} by={}", saved.getChallanNo(), currentUserProvider.currentEmailOrNull());
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), List.of());
    }

    @Transactional
    public FineResponse payFine(UUID fineId, PayFineRequest request) {
        TrafficFine fine = findEntity(fineId);
        if (!Objects.equals(fine.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Traffic fine was modified by another user. Please refresh and retry.");
        }

        FinePaymentStatus targetStatus = request.paymentStatus() == null
            ? FinePaymentStatus.PAID
            : request.paymentStatus();

        fine.setPaymentStatus(targetStatus);
        if (targetStatus == FinePaymentStatus.PAID) {
            fine.setPaidOn(request.paidOn() != null ? request.paidOn() : FleetTimeUtils.today());
        }
        if (request.note() != null && !request.note().isBlank()) {
            // Keep the note written when the driver was confirmed: it explains who was driving and why.
            String paymentNote = "Payment: " + request.note().trim();
            fine.setConfirmNote(fine.getConfirmNote() == null
                ? paymentNote
                : fine.getConfirmNote() + " | " + paymentNote);
        }

        TrafficFine saved = trafficFineRepository.saveAndFlush(fine);
        log.info("Updated fine payment challan={} status={}", saved.getChallanNo(), saved.getPaymentStatus());
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), List.of());
    }

    /**
     * Traces strictly against fleet.vehicle_usage_log. Never guesses when 0 or >1 trips match (F26).
     */
    private List<NearbyTripResponse> applyTrace(TrafficFine fine) {
        List<VehicleUsageLog> matches = usageLogRepository
            .findMatchingByTimeWindow(fine.getVehicleId(), fine.getOffenceAt(), Instant.now());
        if (matches.size() == 1) {
            VehicleUsageLog match = matches.get(0);
            fine.setTraceStatus(FineTraceStatus.MATCHED);
            fine.setUsageLogId(match.getId());
            fine.setLessonNo(match.getLessonNo());
            fine.setInstructorId(match.getInstructorId());
            fine.setInstructorName(match.getInstructorName());
            fine.setLearnerId(match.getLearnerId());
            fine.setLearnerName(match.getLearnerName());
            return List.of();
        }
        fine.setTraceStatus(FineTraceStatus.NOT_FOUND);
        fine.setUsageLogId(null);
        fine.setLessonNo(null);
        fine.setInstructorId(null);
        fine.setInstructorName(null);
        fine.setLearnerId(null);
        fine.setLearnerName(null);
        if (matches.size() > 1) {
            return matches.stream()
                .map(row -> usageLogMapper.toNearbyTrip(row, "MATCH"))
                .toList();
        }
        return findNearbyTrips(fine.getVehicleId(), fine.getOffenceAt());
    }

    private List<NearbyTripResponse> findNearbyTrips(UUID vehicleId, Instant offenceAt) {
        Pageable limitOne = PageRequest.of(0, 1);
        List<NearbyTripResponse> nearby = new ArrayList<>();
        for (VehicleUsageLog logRow : usageLogRepository.findTripsBefore(vehicleId, offenceAt, limitOne)) {
            nearby.add(usageLogMapper.toNearbyTrip(logRow, "BEFORE"));
        }
        for (VehicleUsageLog logRow : usageLogRepository.findTripsAfter(vehicleId, offenceAt, limitOne)) {
            nearby.add(usageLogMapper.toNearbyTrip(logRow, "AFTER"));
        }
        return nearby;
    }

    /**
     * Who had the vehicle according to the usage log. Only a suggestion: staff confirm the driver.
     */
    private String suggestedPerson(TrafficFine fine) {
        String driver = lessonDriver(fine);
        if (driver != null || fine.getUsageLogId() == null) {
            return driver;
        }
        return usageLogRepository.findById(fine.getUsageLogId())
            .map(VehicleUsageLog::getOtherDriverName)
            .orElse(null);
    }

    private static String lessonDriver(TrafficFine fine) {
        if (fine.getLearnerName() != null && fine.getInstructorName() != null) {
            return fine.getLearnerName() + " (learner) with " + fine.getInstructorName() + " (instructor)";
        }
        return fine.getLearnerName() != null ? fine.getLearnerName() : fine.getInstructorName();
    }

    private TrafficFine findEntity(UUID fineId) {
        return trafficFineRepository.findById(fineId)
            .orElseThrow(() -> new ResourceNotFoundException("TRAFFIC_FINE_NOT_FOUND", "Traffic fine not found: " + fineId));
    }
}
