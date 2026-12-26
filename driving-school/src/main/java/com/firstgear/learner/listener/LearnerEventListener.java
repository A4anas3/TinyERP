package com.firstgear.learner.listener;

import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.service.EnrolmentService;
import com.firstgear.shared.event.LearnerBalanceChanged;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.MockReadinessChanged;
import com.firstgear.shared.event.TrialUpdated;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * Same-transaction event listeners updating live copied columns owned by the learner module.
 */
@Component
public class LearnerEventListener {

    private final EnquiryRepository enquiryRepository;
    private final LearnerRepository learnerRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final EnrolmentService enrolmentService;

    public LearnerEventListener(EnquiryRepository enquiryRepository,
                                LearnerRepository learnerRepository,
                                LicenceCaseRepository licenceCaseRepository,
                                EnrolmentService enrolmentService) {
        this.enquiryRepository = enquiryRepository;
        this.learnerRepository = learnerRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.enrolmentService = enrolmentService;
    }

    @EventListener
    public void onTrialUpdated(TrialUpdated event) {
        var enquiryOpt = enquiryRepository.findById(event.enquiryId())
                .or(() -> event.lessonId() == null ? java.util.Optional.empty()
                        : enquiryRepository.findByTrialLessonId(event.lessonId()));
        enquiryOpt.ifPresent(e -> {
            if (event.lessonId() != null) {
                e.setTrialLessonId(event.lessonId());
            }
            if (event.startsAt() != null) {
                e.setTrialAt(event.startsAt());
            }
            if (event.instructorName() != null) {
                e.setTrialInstructorName(event.instructorName());
            }
            if (event.status() != null) {
                e.setTrialStatus(event.status());
                String s = event.status().trim().toUpperCase(Locale.ROOT);
                if (("COMPLETED".equals(s) || "DONE".equals(s))
                        && e.getStatus() != EnquiryStatus.CONVERTED
                        && e.getStatus() != EnquiryStatus.LOST) {
                    e.setStatus(EnquiryStatus.TRIAL_DONE);
                } else if (("CANCELLED".equals(s) || "CANCELED".equals(s))
                        && e.getStatus() == EnquiryStatus.TRIAL_BOOKED) {
                    e.setStatus(EnquiryStatus.CONTACTED);
                }
            }
            if (event.feedback() != null) {
                e.setTrialFeedback(event.feedback());
            }
            enquiryRepository.save(e);
        });
    }

    /**
     * E1 / L24: only update counters when the lesson belongs to the learner's current enrolment,
     * and try to mark the enrolment/learner COMPLETED when remaining lessons reach 0.
     */
    @EventListener
    public void onLessonClosed(LessonClosed event) {
        if (event.learnerId() == null) {
            return;
        }
        learnerRepository.findById(event.learnerId()).ifPresent(l -> {
            if (event.enrolmentId() != null
                    && l.getCurrentEnrolmentId() != null
                    && !event.enrolmentId().equals(l.getCurrentEnrolmentId())) {
                return;
            }
            l.setLessonsTotal(event.lessonsTotal());
            l.setLessonsUsed(event.lessonsUsed());
            l.setLessonsRemaining(event.lessonsRemaining());
            learnerRepository.save(l);

            if (event.lessonsRemaining() <= 0 && l.getCurrentEnrolmentId() != null) {
                enrolmentService.tryCompleteEnrolment(l.getCurrentEnrolmentId());
            }
        });
    }

    @EventListener
    public void onMockReadinessChanged(MockReadinessChanged event) {
        if (event.learnerId() == null || event.vehicleType() == null) {
            return;
        }
        try {
            VehicleType vt = VehicleType.valueOf(event.vehicleType().trim().toUpperCase(Locale.ROOT));
            licenceCaseRepository.findByLearnerIdAndVehicleType(event.learnerId(), vt).ifPresent(lc -> {
                lc.setMockReady(event.mockReady());
                lc.setMockLastScore(event.lastScorePercent());
                licenceCaseRepository.save(lc);
            });
        } catch (IllegalArgumentException ignored) {
            // Ignore unknown vehicle type strings
        }
    }

    @EventListener
    public void onLearnerBalanceChanged(LearnerBalanceChanged event) {
        if (event.learnerId() == null || event.totalDue() == null) {
            return;
        }
        learnerRepository.findById(event.learnerId()).ifPresent(l -> {
            l.setFeeDue(event.totalDue());
            learnerRepository.save(l);
        });
    }
}
