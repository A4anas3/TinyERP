package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.AddFineRequest;
import com.firstgear.fleet.dto.request.ConfirmDriverRequest;
import com.firstgear.fleet.dto.request.PayFineRequest;
import com.firstgear.fleet.dto.request.UpdateFineRequest;
import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.FineTraceStatus;
import com.firstgear.fleet.service.TrafficFineService;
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
@RequestMapping("/api/v1/fines")
@RequiredArgsConstructor
public class TrafficFineController {

    private static final int MAX_PAGE_SIZE = 100;

    private final TrafficFineService trafficFineService;

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> addFine(@Valid @RequestBody AddFineRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(trafficFineService.addFine(request));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<FineResponse>> listFines(
        @RequestParam(required = false) UUID vehicleId,
        @RequestParam(required = false) FineTraceStatus traceStatus,
        @RequestParam(required = false) FinePaymentStatus paymentStatus,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(trafficFineService.listFines(vehicleId, traceStatus, paymentStatus, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> getFine(@PathVariable UUID id) {
        return ResponseEntity.ok(trafficFineService.getFine(id));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> updateFine(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateFineRequest request
    ) {
        return ResponseEntity.ok(trafficFineService.updateFine(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<Void> deleteFine(@PathVariable UUID id) {
        trafficFineService.deleteFine(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/retrace")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> retraceFine(@PathVariable UUID id) {
        return ResponseEntity.ok(trafficFineService.retraceFine(id));
    }

    @PostMapping("/{id}/confirm-driver")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> confirmDriver(
        @PathVariable UUID id,
        @Valid @RequestBody ConfirmDriverRequest request
    ) {
        return ResponseEntity.ok(trafficFineService.confirmDriver(id, request));
    }

    @PostMapping("/{id}/pay")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<FineResponse> payFine(
        @PathVariable UUID id,
        @Valid @RequestBody PayFineRequest request
    ) {
        return ResponseEntity.ok(trafficFineService.payFine(id, request));
    }
}
