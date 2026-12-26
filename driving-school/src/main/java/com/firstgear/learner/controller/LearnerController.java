package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.UpdateLearnerRequest;
import com.firstgear.learner.dto.response.ChildSummaryResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.dto.response.LearnerHistoryResponse;
import com.firstgear.learner.dto.response.LearnerSummaryResponse;
import com.firstgear.learner.dto.response.MyLearnerResponse;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.service.LearnerService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class LearnerController {

    private final LearnerService learnerService;

    public LearnerController(LearnerService learnerService) {
        this.learnerService = learnerService;
    }

    @GetMapping("/learners")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public PageResponse<LearnerSummaryResponse> list(
            @RequestParam(required = false) LearnerStatus status,
            @RequestParam(required = false) String licenceStage,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return learnerService.list(status, licenceStage, q, pageable);
    }

    @GetMapping("/learners/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public LearnerDetailResponse getDetail(@PathVariable UUID id) {
        return learnerService.getDetail(id);
    }

    @PatchMapping("/learners/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public LearnerDetailResponse update(@PathVariable UUID id,
                                        @Valid @RequestBody UpdateLearnerRequest request) {
        return learnerService.update(id, request);
    }

    @GetMapping("/learners/{id}/history")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public LearnerHistoryResponse getHistory(@PathVariable UUID id) {
        return learnerService.getHistory(id);
    }

    @GetMapping("/me/learner")
    @PreAuthorize("hasRole('LEARNER')")
    public MyLearnerResponse getMyLearner() {
        return learnerService.getMyLearner();
    }

    @GetMapping("/me/children")
    @PreAuthorize("hasRole('PARENT')")
    public List<ChildSummaryResponse> getMyChildren() {
        return learnerService.getMyChildren();
    }
}
