package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.AddGovernmentFeeRequest;
import com.firstgear.learner.dto.request.BookRtoTestRequest;
import com.firstgear.learner.dto.request.UpdateLicenceCaseRequest;
import com.firstgear.learner.dto.response.GovernmentFeeResponse;
import com.firstgear.learner.dto.response.GovernmentFeeSubmittedResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.service.LicenceCaseService;
import com.firstgear.learner.service.RtoTestService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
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

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/licence-cases")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class LicenceCaseController {

    private final LicenceCaseService licenceCaseService;
    private final RtoTestService rtoTestService;

    public LicenceCaseController(LicenceCaseService licenceCaseService, RtoTestService rtoTestService) {
        this.licenceCaseService = licenceCaseService;
        this.rtoTestService = rtoTestService;
    }

    @GetMapping
    public PageResponse<LicenceCaseResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) LicenceStage stage,
            @RequestParam(required = false) Integer expiringInDays,
            @PageableDefault(size = 20, sort = "updatedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return licenceCaseService.list(q, stage, expiringInDays, pageable);
    }

    @GetMapping("/{id}")
    public LicenceCaseResponse getDetail(@PathVariable UUID id) {
        return licenceCaseService.getDetail(id);
    }

    @PatchMapping("/{id}")
    public LicenceCaseResponse update(@PathVariable UUID id,
                                      @Valid @RequestBody UpdateLicenceCaseRequest request) {
        return licenceCaseService.update(id, request);
    }

    @PostMapping("/{id}/tests")
    @ResponseStatus(HttpStatus.CREATED)
    public RtoTestResponse bookTest(@PathVariable UUID id,
                                    @Valid @RequestBody BookRtoTestRequest request) {
        return rtoTestService.bookTest(id, request);
    }

    @PostMapping("/{id}/government-fees")
    @ResponseStatus(HttpStatus.CREATED)
    public GovernmentFeeSubmittedResponse addGovernmentFee(@PathVariable UUID id,
                                                           @Valid @RequestBody AddGovernmentFeeRequest request) {
        return licenceCaseService.addGovernmentFee(id, request);
    }

    @GetMapping("/{id}/government-fees")
    public List<GovernmentFeeResponse> listGovernmentFees(@PathVariable UUID id) {
        return licenceCaseService.listGovernmentFees(id);
    }
}
