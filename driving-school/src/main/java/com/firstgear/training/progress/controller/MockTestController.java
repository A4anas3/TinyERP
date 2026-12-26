package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.StartMockTestRequest;
import com.firstgear.training.progress.dto.request.SubmitMockTestRequest;
import com.firstgear.training.progress.dto.response.MockTestPaperResponse;
import com.firstgear.training.progress.dto.response.MockTestResultResponse;
import com.firstgear.training.progress.dto.response.MockTestSummaryResponse;
import com.firstgear.training.progress.dto.response.ReadinessResponse;
import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.service.MockTestService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class MockTestController {

    private final MockTestService mockTestService;

    public MockTestController(MockTestService mockTestService) {
        this.mockTestService = mockTestService;
    }

    @PostMapping("/me/mock-tests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('LEARNER')")
    public MockTestPaperResponse start(@Valid @RequestBody StartMockTestRequest request) {
        return mockTestService.start(request);
    }

    @GetMapping("/me/mock-tests")
    @PreAuthorize("hasRole('LEARNER')")
    public PageResponse<MockTestSummaryResponse> listMyTests(
            @RequestParam(required = false) ProgressVehicleType vehicleType,
            @RequestParam(required = false) MockTestStatus status,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return mockTestService.listMyTests(vehicleType, status, pageable);
    }

    @GetMapping("/me/mock-tests/{id}")
    @PreAuthorize("hasRole('LEARNER')")
    public Object getMyTest(@PathVariable UUID id) {
        return mockTestService.getMyTest(id);
    }

    @PostMapping("/me/mock-tests/{id}/submit")
    @PreAuthorize("hasRole('LEARNER')")
    public MockTestResultResponse submit(
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) SubmitMockTestRequest request
    ) {
        return mockTestService.submit(id, request);
    }

    @GetMapping("/mock-readiness")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public PageResponse<ReadinessResponse> listReadiness(
            @RequestParam(required = false) ProgressVehicleType vehicleType,
            @RequestParam(required = false) Boolean ready,
            @RequestParam(required = false) Boolean attempted,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return mockTestService.listReadiness(vehicleType, ready, attempted, q, pageable);
    }
}
