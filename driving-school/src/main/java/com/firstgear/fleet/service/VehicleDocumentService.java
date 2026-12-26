package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.request.AddVehicleDocumentRequest;
import com.firstgear.fleet.dto.request.UpdateVehicleDocumentRequest;
import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.entity.VehicleDocument;
import com.firstgear.fleet.mapper.VehicleDocumentMapper;
import com.firstgear.fleet.repository.VehicleDocumentRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.VehicleAvailableAgain;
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
public class VehicleDocumentService {

    public static final String INSURANCE_SOURCE_PREFIX = "INSURANCE:";

    private final VehicleDocumentRepository documentRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleService vehicleService;
    private final FleetCostService fleetCostService;
    private final VehicleDocumentMapper documentMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public VehicleDocumentResponse addDocument(UUID vehicleId, AddVehicleDocumentRequest request) {
        Vehicle vehicle = vehicleService.findEntity(vehicleId);
        LocalDate today = FleetTimeUtils.today();
        boolean wasInsuranceExpired = request.docType() == VehicleDocType.INSURANCE
            && vehicle.getInsuranceExpiresOn() != null
            && vehicle.getInsuranceExpiresOn().isBefore(today);

        // Preserve old paper as history before inserting the new current paper
        if (request.docType() != VehicleDocType.OTHER) {
            documentRepository.markPreviousNotCurrent(vehicleId, request.docType());
        }

        VehicleDocument doc = VehicleDocument.builder()
            .vehicleId(vehicle.getId())
            .vehicleCode(vehicle.getCode())
            .registrationNo(vehicle.getRegistrationNo())
            .docType(request.docType())
            .documentNo(FleetTimeUtils.blankToNull(request.documentNo()))
            .issuer(FleetTimeUtils.blankToNull(request.issuer()))
            .issuedOn(request.issuedOn())
            .expiresOn(request.expiresOn())
            .cost(request.cost())
            .filePath(FleetTimeUtils.blankToNull(request.filePath()))
            .isCurrent(Boolean.TRUE)
            .createdByEmail(currentUserProvider.currentEmailOrNull())
            .build();

        VehicleDocument saved = documentRepository.save(doc);
        Vehicle updatedVehicle = vehicleService.syncPaperExpiries(vehicleId);

        // If renewed insurance is valid, release the INSURANCE:{vehicleId} block
        if (wasInsuranceExpired
            && (request.expiresOn() == null || !request.expiresOn().isBefore(today))) {
            eventPublisher.publishEvent(new VehicleAvailableAgain(
                updatedVehicle.getId(),
                updatedVehicle.getCode(),
                INSURANCE_SOURCE_PREFIX + updatedVehicle.getId(),
                Instant.now()
            ));
            if (updatedVehicle.getStatusNote() != null
                && updatedVehicle.getStatusNote().toLowerCase().contains("insurance expired")) {
                updatedVehicle.setStatusNote(null);
                vehicleRepository.save(updatedVehicle);
            }
            log.info("Released expired-insurance block for vehicle={}", updatedVehicle.getCode());
        }

        if (request.cost() != null && request.cost().compareTo(BigDecimal.ZERO) > 0) {
            LocalDate costDate = request.issuedOn() != null ? request.issuedOn() : today;
            fleetCostService.recordCostDelta(
                updatedVehicle,
                FleetCostService.CATEGORY_PAPER,
                saved.getId(),
                costDate,
                request.cost(),
                request.cost(),
                false,
                0,
                String.format("%s paper (%s) for %s",
                    request.docType(), Objects.toString(request.documentNo(), "renewed"), updatedVehicle.getCode()),
                currentUserProvider.currentEmailOrNull()
            );
        }

        log.info("Added document id={} type={} vehicle={}", saved.getId(), saved.getDocType(), saved.getVehicleCode());
        return documentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse updateDocument(
        UUID vehicleId,
        UUID docId,
        UpdateVehicleDocumentRequest request
    ) {
        Vehicle vehicle = vehicleService.findEntity(vehicleId);
        VehicleDocument doc = documentRepository.findByIdAndVehicleId(docId, vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_DOCUMENT_NOT_FOUND", "Vehicle document not found: " + docId));

        if (!Objects.equals(doc.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Vehicle document was modified by another user. Please refresh and retry.");
        }

        BigDecimal oldCost = doc.getCost() == null ? BigDecimal.ZERO : doc.getCost();
        BigDecimal newCost = request.cost() == null ? BigDecimal.ZERO : request.cost();
        BigDecimal costDelta = newCost.subtract(oldCost);

        doc.setDocumentNo(FleetTimeUtils.blankToNull(request.documentNo()));
        doc.setIssuer(FleetTimeUtils.blankToNull(request.issuer()));
        doc.setIssuedOn(request.issuedOn());
        doc.setExpiresOn(request.expiresOn());
        doc.setCost(request.cost());
        doc.setFilePath(FleetTimeUtils.blankToNull(request.filePath()));

        VehicleDocument saved = documentRepository.save(doc);
        if (Boolean.TRUE.equals(saved.getIsCurrent())) {
            vehicleService.syncPaperExpiries(vehicleId);
        }

        if (costDelta.compareTo(BigDecimal.ZERO) != 0) {
            LocalDate costDate = saved.getIssuedOn() != null
                ? saved.getIssuedOn()
                : FleetTimeUtils.toBusinessDate(saved.getCreatedAt());
            fleetCostService.recordCostDelta(
                vehicle,
                FleetCostService.CATEGORY_PAPER,
                saved.getId(),
                costDate,
                costDelta,
                newCost,
                false,
                0,
                String.format("Adjusted %s paper cost for %s", saved.getDocType(), vehicle.getCode()),
                currentUserProvider.currentEmailOrNull()
            );
        }

        return documentMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<VehicleDocumentResponse> listDocuments(
        UUID vehicleId,
        VehicleDocType docType,
        boolean currentOnly,
        Pageable pageable
    ) {
        if (!vehicleRepository.existsById(vehicleId)) {
            throw new ResourceNotFoundException("VEHICLE_NOT_FOUND", "Vehicle not found: " + vehicleId);
        }
        Page<VehicleDocumentResponse> page = documentRepository
            .findFiltered(vehicleId, docType, currentOnly, pageable)
            .map(documentMapper::toResponse);
        return PageResponse.from(page);
    }
}
