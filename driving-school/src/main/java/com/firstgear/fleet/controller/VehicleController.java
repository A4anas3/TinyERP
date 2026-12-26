package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.CorrectOdometerRequest;
import com.firstgear.fleet.dto.request.RegisterVehicleRequest;
import com.firstgear.fleet.dto.request.RetireVehicleRequest;
import com.firstgear.fleet.dto.request.UpdateVehicleRequest;
import com.firstgear.fleet.dto.response.FleetDashboardResponse;
import com.firstgear.fleet.dto.response.VehicleDetailResponse;
import com.firstgear.fleet.dto.response.VehicleOptionResponse;
import com.firstgear.fleet.dto.response.VehicleSummaryResponse;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;
import com.firstgear.fleet.service.VehicleService;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.BadRequestException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/vehicles")
@RequiredArgsConstructor
public class VehicleController {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
        "code", "registrationNo", "vehicleType", "make", "model",
        "manufactureYear", "odometerKm", "status", "nextPaperExpiryOn",
        "nextServiceOn", "breakdownCount", "createdAt", "updatedAt"
    );

    private final VehicleService vehicleService;

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<VehicleDetailResponse> registerVehicle(
        @Valid @RequestBody RegisterVehicleRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(vehicleService.registerVehicle(request));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<VehicleSummaryResponse>> listVehicles(
        @RequestParam(required = false) VehicleType vehicleType,
        @RequestParam(required = false) VehicleStatus status,
        @RequestParam(required = false) Boolean dualControl,
        @RequestParam(required = false) String search,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(defaultValue = "code") String sortBy,
        @RequestParam(defaultValue = "asc") String sortDir
    ) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        if (!ALLOWED_SORT_FIELDS.contains(sortBy)) {
            throw new BadRequestException("INVALID_SORT_FIELD", "Unsupported sort field: " + sortBy);
        }
        Sort sort = "desc".equalsIgnoreCase(sortDir)
            ? Sort.by(sortBy).descending()
            : Sort.by(sortBy).ascending();
        Pageable pageable = PageRequest.of(Math.max(page, 0), safeSize, sort);
        return ResponseEntity.ok(vehicleService.listVehicles(vehicleType, status, dualControl, search, pageable));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ResponseEntity<List<VehicleOptionResponse>> listVehicleOptions() {
        return ResponseEntity.ok(vehicleService.listVehicleOptions());
    }

    @GetMapping("/dashboard")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FleetDashboardResponse> getDashboard() {
        return ResponseEntity.ok(vehicleService.getDashboard());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<VehicleDetailResponse> getVehicleDetail(@PathVariable UUID id) {
        return ResponseEntity.ok(vehicleService.getVehicleDetail(id));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<VehicleDetailResponse> updateVehicle(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateVehicleRequest request
    ) {
        return ResponseEntity.ok(vehicleService.updateVehicle(id, request));
    }

    @PatchMapping("/{id}/odometer")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<VehicleDetailResponse> correctOdometer(
        @PathVariable UUID id,
        @Valid @RequestBody CorrectOdometerRequest request
    ) {
        return ResponseEntity.ok(vehicleService.correctOdometer(id, request));
    }

    @PostMapping("/{id}/retire")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<VehicleDetailResponse> retireVehicle(
        @PathVariable UUID id,
        @Valid @RequestBody RetireVehicleRequest request
    ) {
        return ResponseEntity.ok(vehicleService.retireVehicle(id, request));
    }
}
