package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.RecordTestResultRequest;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import com.firstgear.learner.service.RtoTestService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/rto-tests")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class RtoTestController {

    private final RtoTestService rtoTestService;

    public RtoTestController(RtoTestService rtoTestService) {
        this.rtoTestService = rtoTestService;
    }

    @GetMapping
    public PageResponse<RtoTestResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) RtoTestStatus status,
            @RequestParam(required = false) RtoTestType testType,
            @RequestParam(required = false) UUID licenceCaseId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @PageableDefault(size = 20, sort = "slotAt", direction = Sort.Direction.ASC) Pageable pageable) {
        return rtoTestService.list(q, status, testType, licenceCaseId, fromDate, toDate, pageable);
    }

    @PostMapping("/{id}/result")
    public RtoTestResponse recordResult(@PathVariable UUID id,
                                        @Valid @RequestBody RecordTestResultRequest request) {
        return rtoTestService.recordResult(id, request);
    }
}
