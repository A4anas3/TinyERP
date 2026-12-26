package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.AddFineRequest;
import com.firstgear.fleet.dto.request.ConfirmDriverRequest;
import com.firstgear.fleet.dto.request.PayFineRequest;
import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.dto.response.NearbyTripResponse;
import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.FineTraceStatus;
import com.firstgear.fleet.entity.TrafficFine;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.mapper.TrafficFineMapper;
import com.firstgear.fleet.repository.TrafficFineRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class TrafficFineService {

    private final TrafficFineRepository trafficFineRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleUsageLogService usageLogService;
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

        // Trace driver STRICTLY from fleet.vehicle_usage_log; never guess!
        List<VehicleUsageLog> matches = usageLogService.findMatchingTrips(vehicle.getId(), request.offenceAt());

        FineTraceStatus traceStatus;
        UUID usageLogId = null;
        String lessonNo = null;
        UUID instructorId = null;
        String instructorName = null;
        UUID learnerId = null;
        String learnerName = null;
        List<NearbyTripResponse> nearbyTrips = List.of();

        if (!matches.isEmpty()) {
            VehicleUsageLog match = matches.get(0);
            traceStatus = FineTraceStatus.MATCHED;
            usageLogId = match.getId();
            lessonNo = match.getLessonNo();
            instructorId = match.getInstructorId();
            instructorName = match.getInstructorName();
            learnerId = match.getLearnerId();
            learnerName = match.getLearnerName();
        } else {
            traceStatus = FineTraceStatus.NOT_FOUND;
            nearbyTrips = usageLogService.findNearbyTrips(vehicle.getId(), request.offenceAt());
        }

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
            .traceStatus(traceStatus)
            .usageLogId(usageLogId)
            .lessonNo(lessonNo)
            .instructorId(instructorId)
            .instructorName(instructorName)
            .learnerId(learnerId)
            .learnerName(learnerName)
            .paymentStatus(FinePaymentStatus.UNPAID)
            .filePath(FleetTimeUtils.blankToNull(request.filePath()))
            .createdByEmail(currentUserProvider.currentEmailOrNull())
            .build();

        TrafficFine saved = trafficFineRepository.save(fine);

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
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), nearbyTrips);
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
            // Lists read one table only; the nearby trips of an untraced fine are in its detail view.
            .map(fine -> trafficFineMapper.toResponse(fine, lessonDriver(fine), List.of()));
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public FineResponse getFine(UUID fineId) {
        TrafficFine fine = findEntity(fineId);
        List<NearbyTripResponse> nearby = fine.getTraceStatus() == FineTraceStatus.NOT_FOUND
            ? usageLogService.findNearbyTrips(fine.getVehicleId(), fine.getOffenceAt())
            : List.of();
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

        TrafficFine saved = trafficFineRepository.save(fine);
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

        TrafficFine saved = trafficFineRepository.save(fine);
        log.info("Updated fine payment challan={} status={}", saved.getChallanNo(), saved.getPaymentStatus());
        return trafficFineMapper.toResponse(saved, suggestedPerson(saved), List.of());
    }

    /**
     * Who had the vehicle according to the usage log. Only a suggestion: staff confirm the driver.
     */
    private String suggestedPerson(TrafficFine fine) {
        String driver = lessonDriver(fine);
        if (driver != null || fine.getUsageLogId() == null) {
            return driver;
        }
        return usageLogService.findOtherDriverName(fine.getUsageLogId());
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
