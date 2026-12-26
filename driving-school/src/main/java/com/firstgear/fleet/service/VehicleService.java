package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.CorrectOdometerRequest;
import com.firstgear.fleet.dto.request.RegisterVehicleRequest;
import com.firstgear.fleet.dto.request.RetireVehicleRequest;
import com.firstgear.fleet.dto.request.UpdateVehicleRequest;
import com.firstgear.fleet.dto.response.FleetDashboardResponse;
import com.firstgear.fleet.dto.response.FleetReminderResponse;
import com.firstgear.fleet.dto.response.VehicleDetailResponse;
import com.firstgear.fleet.dto.response.VehicleOptionResponse;
import com.firstgear.fleet.dto.response.VehicleSummaryResponse;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.entity.VehicleDocument;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;
import com.firstgear.fleet.mapper.VehicleMapper;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.ServiceRecordRepository;
import com.firstgear.fleet.repository.TrafficFineRepository;
import com.firstgear.fleet.repository.VehicleDocumentRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class VehicleService {

    private final VehicleRepository vehicleRepository;
    private final VehicleDocumentRepository documentRepository;
    private final BreakdownRepository breakdownRepository;
    private final ServiceRecordRepository serviceRecordRepository;
    private final TrafficFineRepository trafficFineRepository;
    private final VehicleUsageLogRepository usageLogRepository;
    private final TrainingApi trainingApi;
    private final FleetReminderService reminderService;
    private final FleetCostService fleetCostService;
    private final VehicleMapper vehicleMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public VehicleDetailResponse registerVehicle(RegisterVehicleRequest request) {
        String code = FleetTimeUtils.normalizeCode(request.code());
        String regNo = FleetTimeUtils.normalizeRegistrationNo(request.registrationNo());

        if (vehicleRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("VEHICLE_CODE_EXISTS", "Vehicle code already exists: " + code);
        }
        if (vehicleRepository.existsByRegistrationNo(regNo)) {
            throw new ConflictException("REGISTRATION_NO_EXISTS", "Registration number already exists: " + regNo);
        }

        Vehicle vehicle = Vehicle.builder()
            .code(code)
            .registrationNo(regNo)
            .vehicleType(request.vehicleType())
            .make(FleetTimeUtils.blankToNull(request.make()))
            .model(FleetTimeUtils.blankToNull(request.model()))
            .manufactureYear(request.manufactureYear())
            .fuelType(request.fuelType())
            .transmission(request.transmission())
            .dualControl(Boolean.TRUE.equals(request.dualControl()))
            .chassisNo(FleetTimeUtils.blankToNull(request.chassisNo()))
            .engineNo(FleetTimeUtils.blankToNull(request.engineNo()))
            .registeredOn(request.registeredOn())
            .odometerKm(request.odometerKm())
            .status(VehicleStatus.AVAILABLE)
            .nextServiceOn(request.nextServiceOn())
            .nextServiceKm(request.nextServiceKm())
            .breakdownCount(0)
            .photoPath(FleetTimeUtils.blankToNull(request.photoPath()))
            .build();
        vehicle.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        Vehicle saved = vehicleRepository.saveAndFlush(vehicle);
        publishVehicleSaved(saved);
        log.info("Registered vehicle id={} code={} regNo={}", saved.getId(), saved.getCode(), saved.getRegistrationNo());
        return vehicleMapper.toDetail(saved, computeActiveBlockReasons(saved));
    }

    @Transactional(readOnly = true)
    public PageResponse<VehicleSummaryResponse> listVehicles(
        VehicleType vehicleType,
        VehicleStatus status,
        Boolean dualControl,
        String search,
        Pageable pageable
    ) {
        Page<Vehicle> page = vehicleRepository.findFiltered(
            vehicleType,
            status,
            dualControl,
            FleetTimeUtils.escapeLike(search),
            pageable
        );
        List<UUID> vehicleIds = page.getContent().stream().map(Vehicle::getId).toList();
        Set<UUID> breakdownIds = vehicleIds.isEmpty()
            ? Set.of()
            : breakdownRepository.findVehicleIdsWithUnresolvedBreakdown(vehicleIds, BreakdownStatus.RESOLVED);
        Set<UUID> inGarageIds = vehicleIds.isEmpty()
            ? Set.of()
            : serviceRecordRepository.findVehicleIdsByStatus(vehicleIds, ServiceStatus.IN_GARAGE);
        Set<UUID> plannedServiceIds = vehicleIds.isEmpty()
            ? Set.of()
            : serviceRecordRepository.findVehicleIdsWithActivePlannedService(vehicleIds, Instant.now());
        LocalDate today = FleetTimeUtils.today();

        Page<VehicleSummaryResponse> mapped = page.map(v -> {
            List<String> reasons = computeActiveBlockReasons(v, today, breakdownIds, inGarageIds, plannedServiceIds);
            String blockedReason = reasons.isEmpty() ? null : String.join(",", reasons);
            return vehicleMapper.toSummary(v, blockedReason);
        });
        return PageResponse.from(mapped);
    }

    @Transactional(readOnly = true)
    public List<VehicleOptionResponse> listVehicleOptions() {
        return vehicleRepository.findOptions(VehicleStatus.RETIRED);
    }

    @Transactional(readOnly = true)
    public VehicleDetailResponse getVehicleDetail(UUID vehicleId) {
        Vehicle vehicle = findEntity(vehicleId);
        return vehicleMapper.toDetail(vehicle, computeActiveBlockReasons(vehicle));
    }

    @Transactional
    public VehicleDetailResponse updateVehicle(UUID vehicleId, UpdateVehicleRequest request) {
        Vehicle vehicle = findEntity(vehicleId);
        assertVersionMatches(vehicle, request.version());

        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            throw new BadRequestException("VEHICLE_RETIRED", "Retired vehicles cannot be updated");
        }

        vehicle.setMake(FleetTimeUtils.blankToNull(request.make()));
        vehicle.setModel(FleetTimeUtils.blankToNull(request.model()));
        vehicle.setManufactureYear(request.manufactureYear());
        vehicle.setFuelType(request.fuelType());
        vehicle.setTransmission(request.transmission());
        vehicle.setDualControl(Boolean.TRUE.equals(request.dualControl()));
        vehicle.setChassisNo(FleetTimeUtils.blankToNull(request.chassisNo()));
        vehicle.setEngineNo(FleetTimeUtils.blankToNull(request.engineNo()));
        vehicle.setRegisteredOn(request.registeredOn());
        vehicle.setNextServiceOn(request.nextServiceOn());
        vehicle.setNextServiceKm(request.nextServiceKm());
        vehicle.setPhotoPath(FleetTimeUtils.blankToNull(request.photoPath()));

        Vehicle saved = vehicleRepository.saveAndFlush(vehicle);
        publishVehicleSaved(saved);
        log.info("Updated vehicle id={} code={}", saved.getId(), saved.getCode());
        return vehicleMapper.toDetail(saved, computeActiveBlockReasons(saved));
    }

    @Transactional
    public VehicleDetailResponse correctOdometer(UUID vehicleId, CorrectOdometerRequest request) {
        Vehicle vehicle = lockEntity(vehicleId);
        assertVersionMatches(vehicle, request.version());

        int previousKm = vehicle.getOdometerKm();
        vehicle.setOdometerKm(request.odometerKm());
        fleetCostService.recordKmRun(vehicle, FleetTimeUtils.today(), request.odometerKm() - previousKm,
            currentUserProvider.currentEmailOrNull());

        String correctionNote = String.format("Odometer corrected from %d to %d by %s: %s",
            previousKm, request.odometerKm(), currentUserProvider.currentEmailOrNull(), request.reason().trim());
        vehicle.setStatusNote(correctionNote);

        Vehicle saved = vehicleRepository.saveAndFlush(vehicle);
        log.info("Owner odometer correction vehicle={} from={} to={} by={}",
            saved.getCode(), previousKm, request.odometerKm(), currentUserProvider.currentEmailOrNull());
        return vehicleMapper.toDetail(saved, computeActiveBlockReasons(saved));
    }

    @Transactional
    public VehicleDetailResponse retireVehicle(UUID vehicleId, RetireVehicleRequest request) {
        Vehicle vehicle = findEntity(vehicleId);
        assertVersionMatches(vehicle, request.version());

        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            throw new BadRequestException("VEHICLE_ALREADY_RETIRED", "Vehicle is already retired");
        }
        if (breakdownRepository.existsByVehicleIdAndStatusNot(vehicleId, BreakdownStatus.RESOLVED)) {
            throw new ConflictException("OPEN_BREAKDOWN_EXISTS",
                "Cannot retire vehicle while an unresolved breakdown exists");
        }
        if (serviceRecordRepository.existsByVehicleIdAndStatus(vehicleId, ServiceStatus.IN_GARAGE)) {
            throw new ConflictException("ACTIVE_SERVICE_EXISTS",
                "Cannot retire vehicle while it is currently in the garage");
        }
        if (trainingApi.hasFutureLessons(vehicleId)
            || usageLogRepository.existsOpenOrFutureLessonUsage(vehicleId, Instant.now())) {
            throw new ConflictException("FUTURE_LESSONS_EXIST",
                "Cannot retire vehicle while open or future lessons exist");
        }

        vehicle.setStatus(VehicleStatus.RETIRED);
        vehicle.setStatusNote(FleetTimeUtils.blankToNull(request.reason()));

        Vehicle saved = vehicleRepository.saveAndFlush(vehicle);
        publishVehicleSaved(saved);
        log.info("Retired vehicle id={} code={} by={}", saved.getId(), saved.getCode(), currentUserProvider.currentEmailOrNull());
        return vehicleMapper.toDetail(saved, computeActiveBlockReasons(saved));
    }

    @Transactional(readOnly = true)
    public FleetDashboardResponse getDashboard() {
        LocalDate today = FleetTimeUtils.today();
        LocalDate thirtyDays = today.plusDays(FleetReminderService.PAPER_REMINDER_WINDOW_DAYS);
        LocalDate serviceThreshold = today.plusDays(FleetReminderService.SERVICE_REMINDER_DAYS);

        long totalCars = vehicleRepository.countByVehicleType(VehicleType.CAR);
        long totalScooters = vehicleRepository.countByVehicleType(VehicleType.SCOOTER);
        long insuranceExpired = vehicleRepository
            .countByStatusWithMissingOrExpiredInsurance(VehicleStatus.AVAILABLE, today);
        long available = vehicleRepository.countByStatus(VehicleStatus.AVAILABLE) - insuranceExpired;
        long inService = vehicleRepository.countByStatus(VehicleStatus.IN_SERVICE);
        long breakdown = vehicleRepository.countByStatus(VehicleStatus.BREAKDOWN);
        long retired = vehicleRepository.countByStatus(VehicleStatus.RETIRED);
        long openBreakdowns = breakdownRepository.countByStatusNot(BreakdownStatus.RESOLVED);
        long expiredPapers = documentRepository.countExpiredCurrent(today);
        long expiringSoon = documentRepository.countCurrentExpiringBetween(today, thirtyDays);
        long servicesDueSoon = vehicleRepository.findVehiclesDueForService(
            VehicleStatus.RETIRED, serviceThreshold, FleetReminderService.SERVICE_REMINDER_KM
        ).size();
        long unpaidFines = trafficFineRepository.countByPaymentStatus(FinePaymentStatus.UNPAID);

        List<FleetReminderResponse> urgentReminders = reminderService.getActiveReminders(today)
            .stream()
            .filter(r -> "CRITICAL".equals(r.severity()) || "HIGH".equals(r.severity()))
            .limit(20)
            .toList();

        return new FleetDashboardResponse(
            totalCars + totalScooters,
            totalCars,
            totalScooters,
            available,
            insuranceExpired,
            inService,
            breakdown,
            retired,
            openBreakdowns,
            expiredPapers,
            expiringSoon,
            servicesDueSoon,
            unpaidFines,
            urgentReminders
        );
    }

    @Transactional
    public Vehicle syncPaperExpiries(UUID vehicleId) {
        Vehicle vehicle = findEntity(vehicleId);
        List<VehicleDocument> currentDocs = documentRepository.findByVehicleIdAndIsCurrentTrue(vehicleId);

        LocalDate insuranceExpiry = null;
        LocalDate pucExpiry = null;
        LocalDate fitnessExpiry = null;
        LocalDate earliestExpiry = null;

        for (VehicleDocument doc : currentDocs) {
            if (doc.getDocType() == VehicleDocType.INSURANCE) {
                insuranceExpiry = doc.getExpiresOn();
            } else if (doc.getDocType() == VehicleDocType.PUC) {
                pucExpiry = doc.getExpiresOn();
            } else if (doc.getDocType() == VehicleDocType.FITNESS) {
                fitnessExpiry = doc.getExpiresOn();
            }
            if (doc.getExpiresOn() != null) {
                if (earliestExpiry == null || doc.getExpiresOn().isBefore(earliestExpiry)) {
                    earliestExpiry = doc.getExpiresOn();
                }
            }
        }

        vehicle.setInsuranceExpiresOn(insuranceExpiry);
        vehicle.setPucExpiresOn(pucExpiry);
        vehicle.setFitnessExpiresOn(fitnessExpiry);
        vehicle.setNextPaperExpiryOn(earliestExpiry);
        return vehicleRepository.save(vehicle);
    }

    @Transactional(readOnly = true)
    public List<String> computeActiveBlockReasons(Vehicle vehicle) {
        List<String> reasons = new ArrayList<>();
        LocalDate today = FleetTimeUtils.today();
        Instant now = Instant.now();

        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            reasons.add("RETIRED");
        }
        if (vehicle.getVehicleType() == VehicleType.CAR && !Boolean.TRUE.equals(vehicle.getDualControl())) {
            reasons.add("NO_DUAL_CONTROL");
        }
        if (breakdownRepository.existsByVehicleIdAndStatusNot(vehicle.getId(), BreakdownStatus.RESOLVED)) {
            reasons.add("BREAKDOWN");
        }
        if (serviceRecordRepository.existsByVehicleIdAndStatus(vehicle.getId(), ServiceStatus.IN_GARAGE)) {
            reasons.add("IN_SERVICE");
        }
        if (serviceRecordRepository.existsActivePlannedService(vehicle.getId(), now)) {
            reasons.add("PLANNED_SERVICE");
        }
        if (isInsuranceMissingOrExpired(vehicle, today)) {
            reasons.add("INSURANCE_EXPIRED");
        }
        return reasons;
    }

    private List<String> computeActiveBlockReasons(
        Vehicle vehicle,
        LocalDate today,
        Set<UUID> breakdownIds,
        Set<UUID> inGarageIds,
        Set<UUID> plannedServiceIds
    ) {
        List<String> reasons = new ArrayList<>();
        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            reasons.add("RETIRED");
        }
        if (vehicle.getVehicleType() == VehicleType.CAR && !Boolean.TRUE.equals(vehicle.getDualControl())) {
            reasons.add("NO_DUAL_CONTROL");
        }
        if (breakdownIds.contains(vehicle.getId())) {
            reasons.add("BREAKDOWN");
        }
        if (inGarageIds.contains(vehicle.getId())) {
            reasons.add("IN_SERVICE");
        }
        if (plannedServiceIds.contains(vehicle.getId())) {
            reasons.add("PLANNED_SERVICE");
        }
        if (isInsuranceMissingOrExpired(vehicle, today)) {
            reasons.add("INSURANCE_EXPIRED");
        }
        return reasons;
    }

    public static boolean isInsuranceMissingOrExpired(Vehicle vehicle, LocalDate today) {
        return vehicle.getInsuranceExpiresOn() == null || vehicle.getInsuranceExpiresOn().isBefore(today);
    }

    @Transactional
    public void advanceOdometer(Vehicle vehicle, Integer newOdometerKm) {
        if (newOdometerKm == null) {
            return;
        }
        if (newOdometerKm < vehicle.getOdometerKm()) {
            throw new BadRequestException("ODOMETER_DECREASE_NOT_ALLOWED",
                String.format("Odometer cannot go down (current %d km, received %d km). "
                    + "Only OWNER may correct a mistake with a reason.",
                    vehicle.getOdometerKm(), newOdometerKm));
        }
        raiseOdometer(vehicle, newOdometerKm, FleetTimeUtils.today());
    }

    /**
     * Moves the odometer forward when the reading is higher and adds the difference to the month's kilometres.
     * A lower reading is ignored: the odometer never goes down. Call it with a locked vehicle.
     */
    @Transactional
    public void raiseOdometer(Vehicle vehicle, Integer readingKm, LocalDate onDate) {
        if (readingKm == null || readingKm <= vehicle.getOdometerKm()) {
            return;
        }
        int kmRun = readingKm - vehicle.getOdometerKm();
        vehicle.setOdometerKm(readingKm);
        vehicleRepository.save(vehicle);
        fleetCostService.recordKmRun(vehicle, onDate, kmRun, currentUserProvider.currentEmailOrNull());
    }

    @Transactional(readOnly = true)
    public Vehicle findEntity(UUID vehicleId) {
        return vehicleRepository.findById(vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId));
    }

    /**
     * Loads the vehicle with a row lock, so that parallel changes wait for each other instead of failing.
     */
    @Transactional
    public Vehicle lockEntity(UUID vehicleId) {
        return vehicleRepository.findByIdForUpdate(vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId));
    }

    public void publishVehicleSaved(Vehicle vehicle) {
        // VehicleSaved has no "bookable" flag: consumers derive it as
        // status != RETIRED && (vehicleType == SCOOTER || dualControl).
        eventPublisher.publishEvent(new VehicleSaved(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getRegistrationNo(),
            vehicle.getVehicleType().name(),
            vehicle.getMake(),
            vehicle.getModel(),
            vehicle.getFuelType().name(),
            vehicle.getTransmission() == null ? null : vehicle.getTransmission().name(),
            Boolean.TRUE.equals(vehicle.getDualControl()),
            vehicle.getStatus().name(),
            Instant.now()
        ));
    }

    public void assertVersionMatches(Vehicle vehicle, Long expectedVersion) {
        if (!Objects.equals(vehicle.getVersion(), expectedVersion)) {
            throw new ConflictException("STALE_VERSION",
                "Vehicle was modified by another user. Please refresh and retry.");
        }
    }
}
