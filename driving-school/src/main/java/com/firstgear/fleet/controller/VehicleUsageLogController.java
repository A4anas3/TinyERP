package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.AddUsageRequest;
import com.firstgear.fleet.dto.response.UsageResponse;
import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.service.VehicleUsageLogService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/vehicles/{vehicleId}/usage")
@RequiredArgsConstructor
public class VehicleUsageLogController {

    private static final int MAX_PAGE_SIZE = 100;

    private final VehicleUsageLogService usageLogService;

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<UsageResponse>> listUsage(
        @PathVariable UUID vehicleId,
        @RequestParam(required = false) UsagePurpose purpose,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(usageLogService.listUsage(vehicleId, purpose, from, to, pageable));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<UsageResponse> addManualUsage(
        @PathVariable UUID vehicleId,
        @Valid @RequestBody AddUsageRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(usageLogService.addManualUsage(vehicleId, request));
    }
}
