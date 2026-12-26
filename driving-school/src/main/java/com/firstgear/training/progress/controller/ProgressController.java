package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.HandleFeedbackRequest;
import com.firstgear.training.progress.dto.response.FeedbackResponse;
import com.firstgear.training.progress.dto.response.ProgressResponse;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.service.FeedbackService;
import com.firstgear.training.progress.service.ProgressService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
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
@RequestMapping("/api/v1")
public class ProgressController {

    private final ProgressService progressService;
    private final FeedbackService feedbackService;

    public ProgressController(ProgressService progressService, FeedbackService feedbackService) {
        this.progressService = progressService;
        this.feedbackService = feedbackService;
    }

    @GetMapping("/learners/{learnerId}/progress")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ProgressResponse getLearnerProgress(
            @PathVariable UUID learnerId,
            @RequestParam(required = false) ProgressVehicleType vehicleType
    ) {
        return progressService.getLearnerProgress(learnerId, vehicleType);
    }

    @GetMapping("/lesson-feedback")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public PageResponse<FeedbackResponse> listFeedback(
            @RequestParam(required = false) Integer maxRating,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return feedbackService.list(maxRating, from, to, q, pageable);
    }

    @PostMapping("/lesson-feedback/{id}/handled")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public FeedbackResponse handleFeedback(
            @PathVariable UUID id,
            @Valid @RequestBody HandleFeedbackRequest request
    ) {
        return feedbackService.markHandled(id, request);
    }
}
