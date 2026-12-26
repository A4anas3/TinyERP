package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.SubmitReviewRequest;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.Review;
import com.firstgear.learner.entity.ReviewOfferStatus;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.mapper.ReviewMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.LearnerNumberGenerator;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.ReviewRepository;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.EnquiryCreated;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Service
public class ReviewService {

    private static final Duration EDIT_WINDOW = Duration.ofHours(24);

    private final ReviewRepository reviewRepository;
    private final LearnerRepository learnerRepository;
    private final CourseRepository courseRepository;
    private final EnquiryRepository enquiryRepository;
    private final LearnerNumberGenerator numberGenerator;
    private final ReviewMapper reviewMapper;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    public ReviewService(ReviewRepository reviewRepository,
                         LearnerRepository learnerRepository,
                         CourseRepository courseRepository,
                         EnquiryRepository enquiryRepository,
                         LearnerNumberGenerator numberGenerator,
                         ReviewMapper reviewMapper,
                         NotificationService notificationService,
                         ApplicationEventPublisher eventPublisher,
                         CurrentUserProvider currentUserProvider) {
        this.reviewRepository = reviewRepository;
        this.learnerRepository = learnerRepository;
        this.courseRepository = courseRepository;
        this.enquiryRepository = enquiryRepository;
        this.numberGenerator = numberGenerator;
        this.reviewMapper = reviewMapper;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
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

        Instant now = Instant.now();
        // L36: reviews can be edited only within 24 hours of first submission.
        if (review.getSubmittedAt() != null
                && Duration.between(review.getSubmittedAt(), now).compareTo(EDIT_WINDOW) > 0) {
            throw new ConflictException("REVIEW_EDIT_WINDOW_EXPIRED",
                    "Reviews can only be edited within 24 hours of submission.");
        }

        review.setRating(req.rating());
        review.setComment(req.comment() == null || req.comment().isBlank() ? null : req.comment().trim());
        if (review.getSubmittedAt() == null) {
            review.setSubmittedAt(now);
        }

        if (req.offerStatus() != null) {
            review.setOfferStatus(req.offerStatus());
            // L22: accepting the next-course offer creates an enquiry and alerts staff (once).
            if (req.offerStatus() == ReviewOfferStatus.ACCEPTED
                    && review.getOfferedCourseCode() != null
                    && review.getFollowUpEnquiryId() == null) {
                Enquiry created = createNextCourseEnquiry(learner, review, now);
                review.setFollowUpEnquiryId(created.getId());
            }
        }
        return reviewMapper.toResponse(reviewRepository.save(review));
    }

    private Enquiry createNextCourseEnquiry(Learner learner, Review review, Instant now) {
        Course offered = courseRepository.findByCode(review.getOfferedCourseCode()).orElse(null);
        VehicleType vt = (offered != null && offered.getVehicleType() != VehicleType.ANY)
                ? offered.getVehicleType()
                : VehicleType.CAR;
        String courseName = offered != null ? offered.getName() : review.getOfferedCourseName();

        Enquiry enquiry = enquiryRepository.save(Enquiry.builder()
                .enquiryNo(numberGenerator.nextEnquiryNo())
                .fullName(learner.getFullName())
                .phone(learner.getPhone())
                .email(learner.getEmail())
                .dateOfBirth(learner.getDateOfBirth())
                .source(EnquirySource.REFERRAL)
                .vehicleType(vt)
                .courseCode(review.getOfferedCourseCode())
                .courseName(courseName)
                .pickupRequired(Boolean.TRUE.equals(learner.getPickupRequired()))
                .pickupAddress(learner.getPickupAddress())
                .pickupArea(learner.getPickupArea())
                .pickupLat(learner.getPickupLat())
                .pickupLng(learner.getPickupLng())
                .wantsWomanInstructor(Boolean.TRUE.equals(learner.getWantsWomanInstructor()))
                .status(EnquiryStatus.NEW)
                .nextFollowUpAt(now.plus(1, ChronoUnit.DAYS))
                .lastNote("Accepted next-course offer after completing " + review.getCourseName())
                .build());

        eventPublisher.publishEvent(new EnquiryCreated(
                enquiry.getId(),
                enquiry.getEnquiryNo(),
                BusinessTime.toBusinessDate(enquiry.getCreatedAt() != null ? enquiry.getCreatedAt() : now),
                enquiry.getSource().name(),
                enquiry.getVehicleType().name(),
                enquiry.getCourseCode(),
                now
        ));

        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "STAFF",
                "Staff",
                null,
                null,
                "NEXT_COURSE_OFFER_ACCEPTED",
                "Next-course offer accepted: " + learner.getFullName(),
                learner.getFullName() + " accepted the offer for " + courseName
                        + ". Enquiry " + enquiry.getEnquiryNo() + " was created for follow-up.",
                NotificationPriority.NORMAL,
                "ENQUIRY",
                enquiry.getId(),
                "REVIEW_OFFER_ACCEPTED:" + review.getId(),
                now
        ));
        return enquiry;
    }
}
