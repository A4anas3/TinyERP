package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.SubmitReviewRequest;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.service.ReviewService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me/reviews")
@PreAuthorize("hasRole('LEARNER')")
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @PostMapping("/{id}")
    public ReviewResponse submit(@PathVariable UUID id,
                                 @Valid @RequestBody SubmitReviewRequest request) {
        return reviewService.submitMyReview(id, request);
    }
}
