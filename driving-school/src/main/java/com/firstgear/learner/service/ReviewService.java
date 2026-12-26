package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.SubmitReviewRequest;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.Review;
import com.firstgear.learner.mapper.ReviewMapper;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.ReviewRepository;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class ReviewService {

    private final ReviewRepository reviewRepository;
    private final LearnerRepository learnerRepository;
    private final ReviewMapper reviewMapper;
    private final CurrentUserProvider currentUserProvider;

    public ReviewService(ReviewRepository reviewRepository,
                         LearnerRepository learnerRepository,
                         ReviewMapper reviewMapper,
                         CurrentUserProvider currentUserProvider) {
        this.reviewRepository = reviewRepository;
        this.learnerRepository = learnerRepository;
        this.reviewMapper = reviewMapper;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public ReviewResponse submitMyReview(UUID reviewId, SubmitReviewRequest req) {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null || user.email().isBlank()) {
            throw new ForbiddenException("LEARNER_NOT_LINKED", "No email claim present in token.");
        }
        Learner learner = learnerRepository.findByEmailIgnoreCase(user.email())
                .orElseThrow(() -> new ForbiddenException("LEARNER_NOT_FOUND", "No learner matches your login email."));
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("REVIEW_NOT_FOUND", "Review not found."));
        if (!review.getLearnerId().equals(learner.getId())) {
            throw new ForbiddenException("FORBIDDEN", "You can only submit your own review.");
        }
        review.setRating(req.rating());
        review.setComment(req.comment() == null || req.comment().isBlank() ? null : req.comment().trim());
        review.setSubmittedAt(Instant.now());
        if (req.offerStatus() != null) {
            review.setOfferStatus(req.offerStatus());
        }
        return reviewMapper.toResponse(reviewRepository.save(review));
    }
}
