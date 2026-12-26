package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.CompleteServiceRequest;
import com.firstgear.fleet.dto.request.PlanServiceRequest;
import com.firstgear.fleet.dto.response.ServiceResponse;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.ServiceType;
import com.firstgear.fleet.service.ServiceRecordService;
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
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ServiceRecordController {

    private static final int MAX_PAGE_SIZE = 100;

    private final ServiceRecordService serviceRecordService;

    @PostMapping("/vehicles/{vehicleId}/services")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<ServiceResponse> planService(
        @PathVariable UUID vehicleId,
        @Valid @RequestBody PlanServiceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(serviceRecordService.planService(vehicleId, request));
    }

    @GetMapping("/vehicles/{vehicleId}/services")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<ServiceResponse>> listServices(
        @PathVariable UUID vehicleId,
        @RequestParam(required = false) ServiceStatus status,
        @RequestParam(required = false) ServiceType serviceType,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(serviceRecordService.listServices(vehicleId, status, serviceType, pageable));
    }

    @PatchMapping("/services/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<ServiceResponse> updateService(
        @PathVariable UUID id,
        @Valid @RequestBody CompleteServiceRequest request
    ) {
        return ResponseEntity.ok(serviceRecordService.updateService(id, request));
    }

    @DeleteMapping("/services/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<Void> deleteService(@PathVariable UUID id) {
        serviceRecordService.deleteService(id);
        return ResponseEntity.noContent().build();
    }
}
