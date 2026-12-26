package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.CompleteServiceRequest;
import com.firstgear.fleet.dto.request.PlanServiceRequest;
import com.firstgear.fleet.dto.response.ServiceResponse;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.entity.ServiceRecord;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.ServiceType;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.mapper.ServiceRecordMapper;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.ServiceRecordRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleUnavailable;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class ServiceRecordService {

    public static final String SERVICE_SOURCE_PREFIX = "SERVICE:";

    private final ServiceRecordRepository serviceRecordRepository;
    private final VehicleRepository vehicleRepository;
    private final BreakdownRepository breakdownRepository;
    private final VehicleService vehicleService;
    private final FleetCostService fleetCostService;
    private final ServiceRecordMapper serviceRecordMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public ServiceResponse planService(UUID vehicleId, PlanServiceRequest request) {
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        if (vehicle.getStatus() == VehicleStatus.RETIRED) {
            throw new BadRequestException("VEHICLE_RETIRED", "Cannot schedule service for a retired vehicle");
        }
        if (!request.plannedTo().isAfter(request.plannedFrom())) {
            throw new BadRequestException("INVALID_TIME_RANGE", "Planned end time must be after start time");
        }
        if (request.breakdownId() != null) {
            breakdownRepository.findById(request.breakdownId())
                .filter(breakdown -> breakdown.getVehicleId().equals(vehicleId))
                .orElseThrow(() -> new BadRequestException("BREAKDOWN_MISMATCH",
                    "The breakdown does not exist or belongs to another vehicle"));
        }

        if (request.odometerKm() != null) {
            vehicleService.advanceOdometer(vehicle, request.odometerKm());
        }

        ServiceRecord record = ServiceRecord.builder()
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .serviceType(request.serviceType())
            .breakdownId(request.breakdownId())
            .status(ServiceStatus.PLANNED)
            .garageName(FleetTimeUtils.blankToNull(request.garageName()))
            .garagePhone(FleetTimeUtils.blankToNull(request.garagePhone()))
            .plannedFrom(request.plannedFrom())
            .plannedTo(request.plannedTo())
            .odometerKm(request.odometerKm())
            .build();
        record.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        ServiceRecord saved = serviceRecordRepository.saveAndFlush(record);

        eventPublisher.publishEvent(new VehicleUnavailable(
            vehicle.getId(),
            vehicle.getCode(),
            SERVICE_SOURCE_PREFIX + saved.getId(),
            "Planned " + saved.getServiceType().name().toLowerCase() + " service"
                + (saved.getGarageName() != null ? " at " + saved.getGarageName() : ""),
            saved.getPlannedFrom(),
            saved.getPlannedTo()
        ));

        log.info("Planned service id={} vehicle={} from={} to={}",
            saved.getId(), vehicle.getCode(), saved.getPlannedFrom(), saved.getPlannedTo());
        return serviceRecordMapper.toResponse(saved);
    }

    @Transactional
    public ServiceResponse updateService(UUID serviceId, CompleteServiceRequest request) {
        ServiceRecord record = serviceRecordRepository.findById(serviceId)
            .orElseThrow(() -> new ResourceNotFoundException(
                "SERVICE_RECORD_NOT_FOUND", "Service record not found: " + serviceId));

        if (!Objects.equals(record.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Service record was modified by another user. Please refresh and retry.");
        }

        Vehicle vehicle = vehicleService.lockEntity(record.getVehicleId());
        ServiceStatus previousStatus = record.getStatus();
        // F22: keep old status when none is sent
        ServiceStatus targetStatus = request.status() == null ? previousStatus : request.status();
        // F23: enforce allowed lifecycle transitions (PLANNED -> IN_GARAGE -> DONE, or CANCELLED)
        assertValidTransition(previousStatus, targetStatus);

        FleetCostService.CostLine costBefore = costLine(record);
        if (request.cost() != null) {
            assertRepairNotBilledTwice(record);
        }

        boolean plannedWindowChanged = false;
        if (request.plannedFrom() != null || request.plannedTo() != null) {
            if (previousStatus != ServiceStatus.PLANNED) {
                throw new ConflictException("INVALID_SERVICE_TRANSITION",
                    "Planned dates can only be changed while a service is PLANNED");
            }
            Instant newFrom = request.plannedFrom() != null ? request.plannedFrom() : record.getPlannedFrom();
            Instant newTo = request.plannedTo() != null ? request.plannedTo() : record.getPlannedTo();
            if (!newTo.isAfter(newFrom)) {
                throw new BadRequestException("INVALID_TIME_RANGE", "Planned end time must be after start time");
            }
            plannedWindowChanged = !newFrom.equals(record.getPlannedFrom()) || !newTo.equals(record.getPlannedTo());
            record.setPlannedFrom(newFrom);
            record.setPlannedTo(newTo);
        }

        if (request.actualInAt() != null) {
            record.setActualInAt(request.actualInAt());
        }
        if (request.actualOutAt() != null) {
            record.setActualOutAt(request.actualOutAt());
        }
        if (request.odometerKm() != null) {
            vehicleService.advanceOdometer(vehicle, request.odometerKm());
            record.setOdometerKm(request.odometerKm());
        }
        if (request.workDone() != null) {
            record.setWorkDone(FleetTimeUtils.blankToNull(request.workDone()));
        }
        if (request.cost() != null) {
            record.setCost(request.cost());
        }
        if (request.billPath() != null) {
            record.setBillPath(FleetTimeUtils.blankToNull(request.billPath()));
        }
        if (request.nextServiceOn() != null) {
            record.setNextServiceOn(request.nextServiceOn());
        }
        if (request.nextServiceKm() != null) {
            record.setNextServiceKm(request.nextServiceKm());
        }

        record.setStatus(targetStatus);
        if (targetStatus == ServiceStatus.IN_GARAGE && record.getActualInAt() == null) {
            record.setActualInAt(Instant.now());
        }
        if (targetStatus == ServiceStatus.DONE && record.getActualOutAt() == null) {
            record.setActualOutAt(Instant.now());
        }

        ServiceRecord saved = serviceRecordRepository.saveAndFlush(record);

        // Sync vehicle status and service schedule copies
        if (targetStatus == ServiceStatus.PLANNED && plannedWindowChanged) {
            eventPublisher.publishEvent(new VehicleUnavailable(
                vehicle.getId(),
                vehicle.getCode(),
                SERVICE_SOURCE_PREFIX + saved.getId(),
                "Planned " + saved.getServiceType().name().toLowerCase() + " service"
                    + (saved.getGarageName() != null ? " at " + saved.getGarageName() : ""),
                saved.getPlannedFrom(),
                saved.getPlannedTo()
            ));
        } else if (targetStatus == ServiceStatus.IN_GARAGE) {
            if (vehicle.getStatus() != VehicleStatus.BREAKDOWN && vehicle.getStatus() != VehicleStatus.RETIRED) {
                vehicle.setStatus(VehicleStatus.IN_SERVICE);
                vehicleRepository.save(vehicle);
            }
            eventPublisher.publishEvent(new VehicleUnavailable(
                vehicle.getId(),
                vehicle.getCode(),
                SERVICE_SOURCE_PREFIX + saved.getId(),
                "Vehicle in garage for " + saved.getServiceType().name().toLowerCase(),
                saved.getActualInAt(),
                saved.getPlannedTo()
            ));
        } else if (targetStatus == ServiceStatus.DONE || targetStatus == ServiceStatus.CANCELLED) {
            if (targetStatus == ServiceStatus.DONE) {
                vehicle.setLastServiceOn(FleetTimeUtils.toBusinessDate(saved.getActualOutAt()));
                if (saved.getNextServiceOn() != null) {
                    vehicle.setNextServiceOn(saved.getNextServiceOn());
                }
                if (saved.getNextServiceKm() != null) {
                    vehicle.setNextServiceKm(saved.getNextServiceKm());
                }
            }
            boolean hasUnresolvedBreakdown = breakdownRepository
                .existsByVehicleIdAndStatusNot(vehicle.getId(), BreakdownStatus.RESOLVED);
            boolean hasOtherInGarage = serviceRecordRepository
                .existsByVehicleIdAndStatus(vehicle.getId(), ServiceStatus.IN_GARAGE);

            if (!hasUnresolvedBreakdown && !hasOtherInGarage && vehicle.getStatus() == VehicleStatus.IN_SERVICE) {
                vehicle.setStatus(VehicleStatus.AVAILABLE);
            }
            vehicleRepository.save(vehicle);

            if (previousStatus != ServiceStatus.DONE && previousStatus != ServiceStatus.CANCELLED) {
                eventPublisher.publishEvent(new VehicleAvailableAgain(
                    vehicle.getId(),
                    vehicle.getCode(),
                    SERVICE_SOURCE_PREFIX + saved.getId(),
                    saved.getActualOutAt() != null ? saved.getActualOutAt() : Instant.now()
                ));
            }
        }

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_SERVICE,
            saved.getId(),
            costBefore,
            costLine(saved),
            String.format("%s service cost for %s", saved.getServiceType(), vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );
        copyRepairCostToBreakdown(saved);

        log.info("Updated service id={} vehicle={} {} -> {}",
            saved.getId(), vehicle.getCode(), previousStatus, targetStatus);
        return serviceRecordMapper.toResponse(saved);
    }

    @Transactional
    public void deleteService(UUID serviceId) {
        ServiceRecord record = serviceRecordRepository.findById(serviceId)
            .orElseThrow(() -> new ResourceNotFoundException(
                "SERVICE_RECORD_NOT_FOUND", "Service record not found: " + serviceId));
        Vehicle vehicle = vehicleService.lockEntity(record.getVehicleId());
        FleetCostService.CostLine costBefore = costLine(record);
        ServiceStatus previousStatus = record.getStatus();
        UUID breakdownId = record.getBreakdownId();
        ServiceType serviceType = record.getServiceType();

        serviceRecordRepository.delete(record);
        serviceRecordRepository.flush();

        if (previousStatus == ServiceStatus.PLANNED || previousStatus == ServiceStatus.IN_GARAGE) {
            eventPublisher.publishEvent(new VehicleAvailableAgain(
                vehicle.getId(),
                vehicle.getCode(),
                SERVICE_SOURCE_PREFIX + serviceId,
                Instant.now()
            ));
        }
        if (previousStatus == ServiceStatus.IN_GARAGE) {
            boolean hasUnresolvedBreakdown = breakdownRepository
                .existsByVehicleIdAndStatusNot(vehicle.getId(), BreakdownStatus.RESOLVED);
            boolean hasOtherInGarage = serviceRecordRepository
                .existsByVehicleIdAndStatus(vehicle.getId(), ServiceStatus.IN_GARAGE);
            if (!hasUnresolvedBreakdown && !hasOtherInGarage && vehicle.getStatus() == VehicleStatus.IN_SERVICE) {
                vehicle.setStatus(VehicleStatus.AVAILABLE);
                vehicleRepository.save(vehicle);
            }
        }

        if (breakdownId != null) {
            breakdownRepository.findById(breakdownId).ifPresent(breakdown -> {
                BigDecimal remaining = serviceRecordRepository.sumCostByBreakdownId(breakdownId);
                breakdown.setRepairCost(remaining.signum() == 0 ? null : remaining);
                breakdownRepository.save(breakdown);
            });
        }

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_SERVICE,
            serviceId,
            costBefore,
            null,
            String.format("Deleted %s service record for %s", serviceType, vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );
        log.info("Deleted service id={} vehicle={} previousStatus={}", serviceId, vehicle.getCode(), previousStatus);
    }

    @Transactional(readOnly = true)
    public PageResponse<ServiceResponse> listServices(
        UUID vehicleId,
        ServiceStatus status,
        ServiceType serviceType,
        Pageable pageable
    ) {
        if (!vehicleRepository.existsById(vehicleId)) {
            throw new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId);
        }
        Page<ServiceResponse> page = serviceRecordRepository
            .findFiltered(vehicleId, status, serviceType, pageable)
            .map(serviceRecordMapper::toResponse);
        return PageResponse.from(page);
    }

    private static void assertValidTransition(ServiceStatus from, ServiceStatus to) {
        if (from == to) {
            return;
        }
        boolean allowed = switch (from) {
            case PLANNED -> to == ServiceStatus.IN_GARAGE || to == ServiceStatus.CANCELLED;
            case IN_GARAGE -> to == ServiceStatus.DONE || to == ServiceStatus.CANCELLED;
            case DONE, CANCELLED -> false;
        };
        if (!allowed) {
            throw new ConflictException("INVALID_SERVICE_TRANSITION",
                String.format("Cannot move service from %s to %s", from, to));
        }
    }

    private static FleetCostService.CostLine costLine(ServiceRecord record) {
        Instant costAt = record.getActualOutAt() != null ? record.getActualOutAt() : record.getPlannedFrom();
        return new FleetCostService.CostLine(FleetTimeUtils.toBusinessDate(costAt), record.getCost());
    }

    /**
     * A repair can be billed on the service record or typed in when the breakdown is resolved, but not both.
     */
    private void assertRepairNotBilledTwice(ServiceRecord record) {
        if (record.getBreakdownId() == null) {
            return;
        }
        breakdownRepository.findById(record.getBreakdownId()).ifPresent(breakdown -> {
            boolean billedOnBreakdown = breakdown.getRepairCost() != null
                && breakdown.getRepairCost().signum() > 0
                && serviceRecordRepository.sumCostByBreakdownId(breakdown.getId()).signum() == 0;
            if (billedOnBreakdown) {
                throw new ConflictException("REPAIR_COST_ALREADY_RECORDED",
                    "The repair cost was already recorded when breakdown " + breakdown.getBreakdownNo()
                        + " was resolved");
            }
        });
    }

    private void copyRepairCostToBreakdown(ServiceRecord record) {
        if (record.getBreakdownId() == null || record.getCost() == null) {
            return;
        }
        breakdownRepository.findById(record.getBreakdownId()).ifPresent(breakdown -> {
            breakdown.setRepairCost(serviceRecordRepository.sumCostByBreakdownId(breakdown.getId()));
            breakdownRepository.save(breakdown);
        });
    }
}
