package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.request.ReportBreakdownRequest;
import com.firstgear.fleet.dto.request.ResolveBreakdownRequest;
import com.firstgear.fleet.dto.request.UpdateBreakdownRepairCostRequest;
import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.service.BreakdownService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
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

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/breakdowns")
@RequiredArgsConstructor
public class BreakdownController {

    private static final int MAX_PAGE_SIZE = 100;

    private final BreakdownService breakdownService;

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ResponseEntity<BreakdownResponse> reportBreakdown(
        @Valid @RequestBody ReportBreakdownRequest request
    ) {
        // Reassignments run synchronously after the reporting transaction commits.
        BreakdownResponse report = breakdownService.reportBreakdown(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(breakdownService.currentReport(report.id()));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public java.util.List<BreakdownService.ReportStatus> mine() {
        return breakdownService.myReports();
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<PageResponse<BreakdownResponse>> listBreakdowns(
        @RequestParam(required = false) UUID vehicleId,
        @RequestParam(required = false) BreakdownStatus status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return ResponseEntity.ok(breakdownService.listBreakdowns(vehicleId, status, pageable));
    }

    @PostMapping("/{id}/acknowledge")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<BreakdownResponse> acknowledgeBreakdown(@PathVariable UUID id) {
        return ResponseEntity.ok(breakdownService.acknowledgeBreakdown(id));
    }

    @PostMapping("/{id}/in-repair")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<BreakdownResponse> markInRepair(@PathVariable UUID id) {
        return ResponseEntity.ok(breakdownService.markInRepair(id));
    }

    @PostMapping("/{id}/resolve")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<BreakdownResponse> resolveBreakdown(
        @PathVariable UUID id,
        @Valid @RequestBody ResolveBreakdownRequest request
    ) {
        return ResponseEntity.ok(breakdownService.resolveBreakdown(id, request));
    }

    @PatchMapping("/{id}/repair-cost")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<BreakdownResponse> updateRepairCost(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateBreakdownRepairCostRequest request
    ) {
        return ResponseEntity.ok(breakdownService.updateRepairCost(id, request));
    }
}
