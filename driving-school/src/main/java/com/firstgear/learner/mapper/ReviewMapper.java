package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.entity.Review;
import org.springframework.stereotype.Component;

@Component
public class ReviewMapper {
    public ReviewResponse toResponse(Review r) {
        return new ReviewResponse(
                r.getId(),
                r.getLearnerId(),
                r.getLearnerName(),
                r.getCourseName(),
                r.getRequestedAt(),
                r.getRating(),
                r.getComment(),
                r.getSubmittedAt(),
                r.getOfferedCourseCode(),
                r.getOfferedCourseName(),
                r.getOfferStatus()
        );
    }
}
