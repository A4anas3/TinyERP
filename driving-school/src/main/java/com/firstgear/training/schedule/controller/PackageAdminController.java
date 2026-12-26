package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.request.CreatePackageRequest;
import com.firstgear.training.schedule.dto.request.UpdatePreferencesRequest;
import com.firstgear.training.schedule.dto.response.BookableVehicleResponse;
import com.firstgear.training.schedule.dto.response.PackageDetailResponse;
import com.firstgear.training.schedule.dto.response.PackageSummaryResponse;
import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.service.PackageService;
import com.firstgear.training.schedule.service.VehicleCopyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PackageAdminController {

    private final PackageService packageService;
    private final VehicleCopyService vehicleCopyService;

    @GetMapping("/bookable-vehicles")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public List<BookableVehicleResponse> listBookableVehicles(
            @RequestParam(required = false) TrainingVehicleType type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return vehicleCopyService.listVehicles(type, date);
    }

    @GetMapping("/packages")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public PageResponse<PackageSummaryResponse> listPackages(
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) PackageStatus status,
            @RequestParam(defaultValue = "false") boolean withoutBooking,
            Pageable pageable) {
        return packageService.list(learnerId, status, withoutBooking, pageable);
    }

    @GetMapping("/packages/{id}")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public PackageDetailResponse getPackage(@PathVariable UUID id) {
        return packageService.get(id);
    }

    @PatchMapping("/packages/{id}/preferences")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public PackageDetailResponse updatePreferences(@PathVariable UUID id, @Valid @RequestBody UpdatePreferencesRequest req) {
        return packageService.updatePreferences(id, req);
    }

    @PostMapping("/packages")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('OWNER')")
    public PackageDetailResponse createManual(@Valid @RequestBody CreatePackageRequest req) {
        return packageService.createManual(req);
    }
}
