package com.firstgear.training.progress.controller;

import com.firstgear.training.progress.dto.request.GiveFeedbackRequest;
import com.firstgear.training.progress.dto.response.FeedbackResponse;
import com.firstgear.training.progress.dto.response.MyProgressResponse;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.service.FeedbackService;
import com.firstgear.training.progress.service.ProgressService;
import jakarta.validation.Valid;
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
@RequestMapping("/api/v1/me")
public class MyProgressController {

    private final ProgressService progressService;
    private final FeedbackService feedbackService;

    public MyProgressController(ProgressService progressService, FeedbackService feedbackService) {
        this.progressService = progressService;
        this.feedbackService = feedbackService;
    }

    @GetMapping("/progress")
    @PreAuthorize("hasRole('LEARNER')")
    public MyProgressResponse myProgress(@RequestParam(required = false) ProgressVehicleType vehicleType) {
        return progressService.getMyProgress(vehicleType);
    }

    @GetMapping("/children/{learnerId}/progress")
    @PreAuthorize("hasRole('PARENT')")
    public MyProgressResponse childProgress(
            @PathVariable UUID learnerId,
            @RequestParam(required = false) ProgressVehicleType vehicleType
    ) {
        return progressService.getChildProgress(learnerId, vehicleType);
    }

    @PostMapping("/lessons/{id}/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('LEARNER')")
    public FeedbackResponse giveFeedback(
            @PathVariable UUID id,
            @Valid @RequestBody GiveFeedbackRequest request
    ) {
        return feedbackService.giveFeedback(id, request);
    }
}
