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
import com.firstgear.shared.event.VehicleUnavailable;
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
import java.util.Locale;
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
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        LocalDate today = FleetTimeUtils.today();
        boolean wasInsuranceExpired = isInsuranceExpired(vehicle, today);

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
            .build();
        doc.setCreatedByEmail(currentUserProvider.currentEmailOrNull());

        VehicleDocument saved = documentRepository.saveAndFlush(doc);
        Vehicle updatedVehicle = vehicleService.syncPaperExpiries(vehicleId);

        publishInsuranceChange(updatedVehicle, wasInsuranceExpired, today);

        if (request.cost() != null && request.cost().compareTo(BigDecimal.ZERO) > 0) {
            fleetCostService.recordCost(
                updatedVehicle,
                FleetCostService.CATEGORY_PAPER,
                saved.getId(),
                null,
                costLine(saved),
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
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        LocalDate today = FleetTimeUtils.today();
        boolean wasInsuranceExpired = isInsuranceExpired(vehicle, today);
        VehicleDocument doc = documentRepository.findByIdAndVehicleId(docId, vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_DOCUMENT_NOT_FOUND", "Vehicle document not found: " + docId));

        if (!Objects.equals(doc.getVersion(), request.version())) {
            throw new ConflictException("STALE_VERSION",
                "Vehicle document was modified by another user. Please refresh and retry.");
        }

        FleetCostService.CostLine costBefore = costLine(doc);

        doc.setDocumentNo(FleetTimeUtils.blankToNull(request.documentNo()));
        doc.setIssuer(FleetTimeUtils.blankToNull(request.issuer()));
        doc.setIssuedOn(request.issuedOn());
        doc.setExpiresOn(request.expiresOn());
        doc.setCost(request.cost());
        doc.setFilePath(FleetTimeUtils.blankToNull(request.filePath()));

        VehicleDocument saved = documentRepository.saveAndFlush(doc);
        if (Boolean.TRUE.equals(saved.getIsCurrent())) {
            Vehicle updatedVehicle = vehicleService.syncPaperExpiries(vehicleId);
            publishInsuranceChange(updatedVehicle, wasInsuranceExpired, today);
        }

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_PAPER,
            saved.getId(),
            costBefore,
            costLine(saved),
            String.format("Adjusted %s paper cost for %s", saved.getDocType(), vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );

        return documentMapper.toResponse(saved);
    }

    @Transactional
    public void deleteDocument(UUID vehicleId, UUID docId) {
        Vehicle vehicle = vehicleService.lockEntity(vehicleId);
        LocalDate today = FleetTimeUtils.today();
        boolean wasInsuranceExpired = isInsuranceExpired(vehicle, today);

        VehicleDocument doc = documentRepository.findByIdAndVehicleId(docId, vehicleId)
            .orElseThrow(() -> new ResourceNotFoundException(
                "VEHICLE_DOCUMENT_NOT_FOUND", "Vehicle document not found: " + docId));

        FleetCostService.CostLine costBefore = costLine(doc);
        boolean wasCurrent = Boolean.TRUE.equals(doc.getIsCurrent());
        VehicleDocType docType = doc.getDocType();

        documentRepository.delete(doc);
        documentRepository.flush();

        if (wasCurrent && docType != VehicleDocType.OTHER) {
            documentRepository
                .findFirstByVehicleIdAndDocTypeAndIdNotOrderByExpiresOnDescCreatedAtDesc(vehicleId, docType, docId)
                .ifPresent(prev -> {
                    prev.setIsCurrent(Boolean.TRUE);
                    documentRepository.save(prev);
                });
        }

        if (wasCurrent) {
            Vehicle updatedVehicle = vehicleService.syncPaperExpiries(vehicleId);
            publishInsuranceChange(updatedVehicle, wasInsuranceExpired, today);
        }

        fleetCostService.recordCost(
            vehicle,
            FleetCostService.CATEGORY_PAPER,
            docId,
            costBefore,
            null,
            String.format("Deleted %s paper for %s", docType, vehicle.getCode()),
            currentUserProvider.currentEmailOrNull()
        );
        log.info("Deleted document id={} type={} vehicle={}", docId, docType, vehicle.getCode());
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

    /**
     * Blocks the vehicle with no end time. Safe to repeat: the block is identified by its sourceRef.
     */
    public void publishInsuranceExpired(Vehicle vehicle, LocalDate today) {
        String reason = vehicle.getInsuranceExpiresOn() == null
            ? "Insurance missing"
            : "Insurance expired on " + vehicle.getInsuranceExpiresOn();
        eventPublisher.publishEvent(new VehicleUnavailable(
            vehicle.getId(),
            vehicle.getCode(),
            INSURANCE_SOURCE_PREFIX + vehicle.getId(),
            reason,
            today.atStartOfDay(FleetTimeUtils.BUSINESS_ZONE).toInstant(),
            null
        ));
    }

    /**
     * Any change of the insurance date can end or start the block, whether the paper was renewed or only corrected.
     */
    private void publishInsuranceChange(Vehicle vehicle, boolean wasExpired, LocalDate today) {
        boolean expired = isInsuranceExpired(vehicle, today);
        if (wasExpired == expired) {
            return;
        }
        if (expired) {
            publishInsuranceExpired(vehicle, today);
            log.warn("Insurance date of vehicle={} is in the past; vehicle blocked", vehicle.getCode());
            return;
        }
        eventPublisher.publishEvent(new VehicleAvailableAgain(
            vehicle.getId(),
            vehicle.getCode(),
            INSURANCE_SOURCE_PREFIX + vehicle.getId(),
            Instant.now()
        ));
        if (vehicle.getStatusNote() != null
            && (vehicle.getStatusNote().toLowerCase(Locale.ROOT).contains("insurance expired")
                || vehicle.getStatusNote().toLowerCase(Locale.ROOT).contains("insurance missing"))) {
            vehicle.setStatusNote(null);
            vehicleRepository.save(vehicle);
        }
        log.info("Released expired-insurance block for vehicle={}", vehicle.getCode());
    }

    private static boolean isInsuranceExpired(Vehicle vehicle, LocalDate today) {
        return VehicleService.isInsuranceMissingOrExpired(vehicle, today);
    }

    private static FleetCostService.CostLine costLine(VehicleDocument doc) {
        LocalDate costOn = doc.getIssuedOn() != null
            ? doc.getIssuedOn()
            : FleetTimeUtils.toBusinessDate(doc.getCreatedAt());
        return new FleetCostService.CostLine(costOn, doc.getCost());
    }
}
