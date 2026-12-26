package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.AddVehicleDocumentRequest;
import com.firstgear.fleet.dto.request.UpdateVehicleDocumentRequest;
import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.service.VehicleDocumentService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/vehicles/{vehicleId}/documents")
@RequiredArgsConstructor
public class VehicleDocumentController {

    private static final int MAX_PAGE_SIZE = 100;

    private final VehicleDocumentService documentService;

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<VehicleDocumentResponse> addDocument(
        @PathVariable UUID vehicleId,
        @Valid @RequestBody AddVehicleDocumentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(documentService.addDocument(vehicleId, request));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<VehicleDocumentResponse>> listDocuments(
        @PathVariable UUID vehicleId,
        @RequestParam(required = false) VehicleDocType docType,
        @RequestParam(defaultValue = "false") boolean currentOnly,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(documentService.listDocuments(vehicleId, docType, currentOnly, pageable));
    }

    @PatchMapping("/{docId}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<VehicleDocumentResponse> updateDocument(
        @PathVariable UUID vehicleId,
        @PathVariable UUID docId,
        @Valid @RequestBody UpdateVehicleDocumentRequest request
    ) {
        return ResponseEntity.ok(documentService.updateDocument(vehicleId, docId, request));
    }

    @DeleteMapping("/{docId}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<Void> deleteDocument(
        @PathVariable UUID vehicleId,
        @PathVariable UUID docId
    ) {
        documentService.deleteDocument(vehicleId, docId);
        return ResponseEntity.noContent().build();
    }
}
