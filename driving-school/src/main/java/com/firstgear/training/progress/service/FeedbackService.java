package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.training.progress.dto.request.GiveFeedbackRequest;
import com.firstgear.training.progress.dto.request.HandleFeedbackRequest;
import com.firstgear.training.progress.dto.response.FeedbackResponse;
import com.firstgear.training.progress.entity.LessonFeedback;
import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.repository.LessonFeedbackRepository;
import com.firstgear.training.progress.repository.LessonNoteRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class FeedbackService {

    private static final int FEEDBACK_WINDOW_DAYS = 7;
    private static final Set<String> ALLOWED_SORTS = Set.of("rating", "lessonOn", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Order.desc("lessonOn"), Sort.Order.desc("createdAt"));

    private final LessonFeedbackRepository feedbackRepository;
    private final LessonNoteRepository lessonNoteRepository;
    private final ProgressSupport support;
    private final CurrentUserProvider currentUserProvider;
    private final NotificationService notificationService;

    public FeedbackService(LessonFeedbackRepository feedbackRepository,
                           LessonNoteRepository lessonNoteRepository,
                           ProgressSupport support,
                           CurrentUserProvider currentUserProvider,
                           NotificationService notificationService) {
        this.feedbackRepository = feedbackRepository;
        this.lessonNoteRepository = lessonNoteRepository;
        this.support = support;
        this.currentUserProvider = currentUserProvider;
        this.notificationService = notificationService;
    }

    @Transactional
    public FeedbackResponse giveFeedback(UUID lessonId, GiveFeedbackRequest request) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);

        LessonNote note = lessonNoteRepository.findByLessonId(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND",
                        "Completed lesson not found for feedback."));
        if (!note.getLearnerId().equals(learnerId)) {
            throw new ForbiddenException("FORBIDDEN", "You can submit feedback only for your own lessons.");
        }
        if (Instant.now().isAfter(note.getLessonClosedAt().plus(Duration.ofDays(FEEDBACK_WINDOW_DAYS)))) {
            throw new ConflictException("FEEDBACK_WINDOW_CLOSED",
                    "Feedback can only be submitted within " + FEEDBACK_WINDOW_DAYS + " days after the lesson.");
        }
        if (feedbackRepository.existsByLessonId(lessonId)) {
            throw new ConflictException("FEEDBACK_ALREADY_GIVEN", "Feedback has already been submitted for this lesson.");
        }

        LessonFeedback feedback = new LessonFeedback();
        feedback.setLessonId(note.getLessonId());
        feedback.setLessonNo(note.getLessonNo());
        feedback.setLessonOn(note.getLessonOn());
        feedback.setLearnerId(note.getLearnerId());
        feedback.setLearnerName(note.getLearnerName());
        feedback.setInstructorId(note.getInstructorId());
        feedback.setInstructorName(note.getInstructorName());
        feedback.setRating(request.rating());
        feedback.setComment(request.comment() == null || request.comment().isBlank() ? null : request.comment().trim());
        LessonFeedback saved = feedbackRepository.saveAndFlush(feedback);

        if (saved.getRating() <= 2) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    AppRole.STAFF.name(),
                    "Staff",
                    null,
                    null,
                    "LOW_RATING",
                    "Low lesson rating (" + saved.getRating() + "/5)",
                    "Lesson " + saved.getLessonNo() + " received " + saved.getRating()
                            + " star(s). Please follow up with the learner.",
                    NotificationPriority.URGENT,
                    "LESSON_FEEDBACK",
                    saved.getId(),
                    "LOW_RATING:" + saved.getLessonId(),
                    Instant.now()
            ));
        }

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<FeedbackResponse> list(Integer maxRating, LocalDate from, LocalDate to, String q, Pageable pageable) {
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_SORTS, DEFAULT_SORT);
        Specification<LessonFeedback> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (maxRating != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("rating"), maxRating));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("lessonOn"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("lessonOn"), to));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        spec = spec.and(ProgressSupport.textSearch(q, "learnerName", "instructorName", "comment"));
        Page<FeedbackResponse> page = feedbackRepository.findAll(spec, safe).map(FeedbackService::toResponse);
        return PageResponse.from(page);
    }

    @Transactional
    public FeedbackResponse markHandled(UUID id, HandleFeedbackRequest request) {
        CurrentUser user = currentUserProvider.require();
        LessonFeedback feedback = feedbackRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FEEDBACK_NOT_FOUND", "Feedback not found."));
        feedback.setHandledByEmail(user.email());
        feedback.setHandledNote(request.note().trim());
        feedback.setHandledAt(Instant.now());
        return toResponse(feedbackRepository.saveAndFlush(feedback));
    }

    private static FeedbackResponse toResponse(LessonFeedback f) {
        return new FeedbackResponse(
                f.getId(), f.getLessonId(), f.getLessonNo(), f.getLessonOn(), f.getLearnerId(), f.getLearnerName(),
                f.getInstructorId(), f.getInstructorName(), f.getRating(), f.getComment(),
                f.getHandledByEmail(), f.getHandledNote(), f.getHandledAt(), f.getCreatedAt()
        );
    }
}
