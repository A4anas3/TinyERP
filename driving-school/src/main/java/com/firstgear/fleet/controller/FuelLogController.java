package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.AddFuelRequest;
import com.firstgear.fleet.dto.request.UpdateFuelRequest;
import com.firstgear.fleet.dto.response.FuelResponse;
import com.firstgear.fleet.service.FuelLogService;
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

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/vehicles/{vehicleId}/fuel")
@RequiredArgsConstructor
public class FuelLogController {

    private static final int MAX_PAGE_SIZE = 100;

    private final FuelLogService fuelLogService;

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ResponseEntity<FuelResponse> addFuel(
        @PathVariable UUID vehicleId,
        @Valid @RequestBody AddFuelRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(fuelLogService.addFuel(vehicleId, request));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ResponseEntity<PageResponse<FuelResponse>> listFuel(
        @PathVariable UUID vehicleId,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(fuelLogService.listFuel(vehicleId, from, to, pageable));
    }

    @PatchMapping("/{fuelId}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FuelResponse> updateFuel(
        @PathVariable UUID vehicleId,
        @PathVariable UUID fuelId,
        @Valid @RequestBody UpdateFuelRequest request
    ) {
        return ResponseEntity.ok(fuelLogService.updateFuel(vehicleId, fuelId, request));
    }

    @DeleteMapping("/{fuelId}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<Void> deleteFuel(
        @PathVariable UUID vehicleId,
        @PathVariable UUID fuelId
    ) {
        fuelLogService.deleteFuel(vehicleId, fuelId);
        return ResponseEntity.noContent().build();
    }
}
