package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.BookRtoTestRequest;
import com.firstgear.learner.dto.request.RecordTestResultRequest;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.entity.Review;
import com.firstgear.learner.entity.ReviewOfferStatus;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import com.firstgear.learner.mapper.RtoTestMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.learner.repository.ReviewRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.event.RtoTestResultRecorded;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class RtoTestService {

    private static final Set<RtoTestStatus> NOT_AN_ATTEMPT =
            EnumSet.of(RtoTestStatus.CANCELLED, RtoTestStatus.RESCHEDULED);

    private static final Set<LicenceStage> ALLOWED_STAGES_FOR_LL_TEST = EnumSet.of(
            LicenceStage.DOCS_COLLECTED,
            LicenceStage.LL_APPLIED,
            LicenceStage.RETEST_NEEDED
    );

    private static final Set<LicenceStage> ALLOWED_STAGES_FOR_DL_TEST = EnumSet.of(
            LicenceStage.LL_ISSUED,
            LicenceStage.RETEST_NEEDED
    );
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "updatedAt", "slotAt", "status", "testType", "attemptNo", "learnerName"
    );

    private static final Logger log = LoggerFactory.getLogger(RtoTestService.class);

    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final RtoTestRepository rtoTestRepository;
    private final EnrolmentRepository enrolmentRepository;
    private final CourseRepository courseRepository;
    private final LearnerRepository learnerRepository;
    private final ReviewRepository reviewRepository;
    private final RtoTestMapper rtoTestMapper;
    private final EnrolmentService enrolmentService;
    private final TrainingApi trainingApi;
    private final SettingService settingService;
    private final NotificationService notificationService;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    public RtoTestService(LicenceCaseRepository licenceCaseRepository,
                          LicenceStageLogRepository stageLogRepository,
                          RtoTestRepository rtoTestRepository,
                          EnrolmentRepository enrolmentRepository,
                          CourseRepository courseRepository,
                          LearnerRepository learnerRepository,
                          ReviewRepository reviewRepository,
                          RtoTestMapper rtoTestMapper,
                          EnrolmentService enrolmentService,
                          TrainingApi trainingApi,
                          SettingService settingService,
                          NotificationService notificationService,
                          CurrentUserProvider currentUserProvider,
                          ApplicationEventPublisher eventPublisher) {
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.rtoTestRepository = rtoTestRepository;
        this.enrolmentRepository = enrolmentRepository;
        this.courseRepository = courseRepository;
        this.learnerRepository = learnerRepository;
        this.reviewRepository = reviewRepository;
        this.rtoTestMapper = rtoTestMapper;
        this.enrolmentService = enrolmentService;
        this.trainingApi = trainingApi;
        this.settingService = settingService;
        this.notificationService = notificationService;
        this.currentUserProvider = currentUserProvider;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public PageResponse<RtoTestResponse> list(String q, RtoTestStatus status,
                                              RtoTestType testType,
                                              UUID licenceCaseId,
                                              LocalDate fromDate,
                                              LocalDate toDate,
                                              Pageable pageable) {
        SortValidator.validate(pageable, ALLOWED_SORT_FIELDS);
        Instant fromAt = fromDate != null ? BusinessTime.atStartOfDay(fromDate).toInstant() : Instant.EPOCH;
        Instant toAt = toDate != null ? BusinessTime.atStartOfDay(toDate.plusDays(1)).toInstant() : Instant.EPOCH;
        // Multiple learners can have the same RTO slot.
        if (pageable.isPaged() && pageable.getSort().getOrderFor("id") == null) {
            pageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                    pageable.getSort().and(Sort.by("id")));
        }
        Page<RtoTest> page = rtoTestRepository.search(
                q == null ? "" : q.strip(),
                status,
                testType,
                licenceCaseId != null,
                licenceCaseId,
                fromDate != null,
                fromAt,
                toDate != null,
                toAt,
                pageable
        );
        return PageResponse.from(page.map(rtoTestMapper::toResponse));
    }

    @Transactional
    public RtoTestResponse bookTest(UUID licenceCaseId, BookRtoTestRequest req) {
        LicenceCase lc = licenceCaseRepository.findById(licenceCaseId)
                .orElseThrow(() -> new ResourceNotFoundException("LICENCE_CASE_NOT_FOUND", "Licence case not found."));

        // L14: test slot must be in the future.
        if (!req.slotAt().isAfter(Instant.now())) {
            throw new BadRequestException("TEST_SLOT_IN_PAST", "RTO test slot must be in the future.");
        }

        LocalDate testDate = BusinessTime.toBusinessDate(req.slotAt());

        if (req.testType() == RtoTestType.LEARNER_LICENCE) {
            Learner learner = learnerRepository.findById(lc.getLearnerId())
                    .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
            if (lc.getStage() == LicenceStage.DOCS_PENDING || !Boolean.TRUE.equals(learner.getDocumentsComplete())) {
                if (ALLOWED_STAGES_FOR_LL_TEST.contains(lc.getStage()) || lc.getStage() == LicenceStage.DOCS_PENDING) {
                    throw new BadRequestException("DOCUMENTS_INCOMPLETE",
                            "All required documents must be verified before booking a learner's licence test.");
                }
            }
            if (!ALLOWED_STAGES_FOR_LL_TEST.contains(lc.getStage())) {
                throw new ConflictException("INVALID_STAGE_FOR_TEST",
                        "Cannot book a learner's licence test when case stage is " + lc.getStage() + ".");
            }
        } else {
            if (!ALLOWED_STAGES_FOR_DL_TEST.contains(lc.getStage())) {
                throw new ConflictException("INVALID_STAGE_FOR_TEST",
                        "Cannot book a driving test when case stage is " + lc.getStage() + ".");
            }
            if (lc.getLlIssuedOn() == null || lc.getDlEligibleOn() == null || lc.getLlExpiresOn() == null) {
                throw new BadRequestException("LL_REQUIRED",
                        "Learner's licence details must be recorded before booking a driving test.");
            }
            if (testDate.isBefore(lc.getDlEligibleOn())) {
                throw new BadRequestException("TEST_TOO_EARLY",
                        "Driving test cannot be booked before eligibility date " + lc.getDlEligibleOn() + ".");
            }
            if (testDate.isAfter(lc.getLlExpiresOn())) {
                throw new BadRequestException("LL_EXPIRED_FOR_TEST",
                        "Driving test cannot be booked after learner's licence expiry date " + lc.getLlExpiresOn() + ".");
            }
        }

        if (rtoTestRepository.existsByLicenceCaseIdAndTestTypeAndStatus(
                lc.getId(), req.testType(), RtoTestStatus.BOOKED)) {
            throw new ConflictException("TEST_ALREADY_BOOKED",
                    "A test is already booked. Record its result, or mark it RESCHEDULED or CANCELLED, before booking another.");
        }

        // A booking that was moved or cancelled was never taken, so it does not use up an attempt.
        int attemptNo = rtoTestRepository.countByLicenceCaseIdAndTestTypeAndStatusNotIn(
                lc.getId(), req.testType(), NOT_AN_ATTEMPT) + 1;
        RtoTest test = RtoTest.builder()
                .licenceCaseId(lc.getId())
                .learnerId(lc.getLearnerId())
                .learnerName(lc.getLearnerName())
                .learnerPhone(lc.getLearnerPhone())
                .testType(req.testType())
                .attemptNo(attemptNo)
                .rtoOffice(trimOrNull(req.rtoOffice()))
                .bookingRef(trimOrNull(req.bookingRef()))
                .slotAt(req.slotAt())
                .status(RtoTestStatus.BOOKED)
                .build();
        RtoTest saved = rtoTestRepository.save(test);

        String warning = null;
        if (req.testType() == RtoTestType.DRIVING && includesTestCar(lc)) {
            // E5: TrainingApi.reserveTestCar never throws when no car is free; it returns held=false + reason.
            // Do not wrap in try/catch inside the same transaction.
            TrainingApi.ReservedTestCarResult reserved = trainingApi.reserveTestCar(
                    new TrainingApi.ReserveTestCarCommand(
                            saved.getId(),
                            lc.getId(),
                            lc.getLearnerId(),
                            lc.getLearnerName(),
                            lc.getVehicleType().name(),
                            req.slotAt(),
                            saved.getRtoOffice()
                    ));
            if (reserved != null && reserved.held()) {
                saved.setVehicleId(reserved.vehicleId());
                saved.setVehicleCode(reserved.vehicleCode());
                saved.setTestLessonId(reserved.testLessonId());
                lc.setTestVehicleId(reserved.vehicleId());
                lc.setTestVehicleCode(reserved.vehicleCode());
                saved = rtoTestRepository.save(saved);
            } else {
                String reason = (reserved != null && reserved.reason() != null && !reserved.reason().isBlank())
                        ? reserved.reason()
                        : "No test-day car is available.";
                warning = "Test saved, but test-day car could not be held: " + reason;
                log.warn("Could not reserve test car for rtoTest {}: {}", saved.getId(), reason);
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.IN_APP,
                        "STAFF",
                        "Staff",
                        null,
                        null,
                        "TEST_CAR_UNAVAILABLE",
                        "Urgent: Test-day car could not be reserved",
                        "RTO driving test for " + lc.getLearnerName() + " on " + testDate
                                + " was saved, but no test car could be reserved: " + reason,
                        NotificationPriority.URGENT,
                        "RTO_TEST",
                        saved.getId(),
                        "TEST_CAR_URGENT:" + saved.getId(),
                        Instant.now()
                ));
            }
        }

        LicenceStage nextStage = req.testType() == RtoTestType.LEARNER_LICENCE
                ? LicenceStage.LL_TEST_BOOKED
                : LicenceStage.DL_TEST_BOOKED;
        if (req.testType() == RtoTestType.LEARNER_LICENCE) {
            lc.setLlTestAt(req.slotAt());
        } else {
            lc.setDlTestAt(req.slotAt());
        }
        transitionStage(lc, nextStage, req.testType() + " test booked (attempt " + attemptNo + ")");

        return rtoTestMapper.toResponse(saved, warning, null);
    }

    @Transactional
    public RtoTestResponse recordResult(UUID testId, RecordTestResultRequest req) {
        if (req.status() == RtoTestStatus.BOOKED) {
            throw new BadRequestException("INVALID_RESULT_STATUS", "Result status cannot be BOOKED.");
        }
        RtoTest test = rtoTestRepository.findById(testId)
                .orElseThrow(() -> new ResourceNotFoundException("RTO_TEST_NOT_FOUND", "RTO test not found."));
        LicenceCase lc = licenceCaseRepository.findById(test.getLicenceCaseId())
                .orElseThrow(() -> new ResourceNotFoundException("LICENCE_CASE_NOT_FOUND", "Licence case not found."));

        // Recording a result twice would count the first attempt twice and send a second review request.
        if (test.getStatus() != RtoTestStatus.BOOKED) {
            throw new ConflictException("RESULT_ALREADY_RECORDED",
                    "This test already has the result " + test.getStatus() + ".");
        }

        Instant now = Instant.now();
        // L20: outcome results (PASSED/FAILED/ABSENT) cannot be saved before the test time.
        if (!NOT_AN_ATTEMPT.contains(req.status()) && test.getSlotAt().isAfter(now)) {
            throw new BadRequestException("TEST_IN_FUTURE",
                    "Cannot record a test result before the scheduled test time.");
        }

        // L39: passing the learner's licence test requires LL number and issue date.
        if (test.getTestType() == RtoTestType.LEARNER_LICENCE && req.status() == RtoTestStatus.PASSED) {
            if (req.llNumber() == null || req.llNumber().isBlank() || req.llIssuedOn() == null) {
                throw new BadRequestException("LL_DETAILS_REQUIRED",
                        "Passing the learner's licence test requires llNumber and llIssuedOn.");
            }
            if (req.llIssuedOn().isAfter(BusinessTime.today())) {
                throw new BadRequestException("INVALID_LICENCE_DATE",
                        "Learner's licence issue date cannot be in the future.");
            }
        }

        String actorEmail = currentUserProvider.require().email();
        test.setStatus(req.status());
        test.setResultNote(trimOrNull(req.resultNote()));
        test.setResultByEmail(actorEmail);
        test.setResultAt(now);

        LocalDate suggestedRetestDate = null;
        boolean passedFirstTry = false;

        if (test.getTestType() == RtoTestType.DRIVING) {
            if (test.getStatus() == RtoTestStatus.PASSED) {
                lc.setDlAttempts(Math.max(lc.getDlAttempts(), test.getAttemptNo()));
                passedFirstTry = test.getAttemptNo() == 1;
                lc.setPassedFirstTry(passedFirstTry);
                transitionStage(lc, LicenceStage.PASSED, "Passed driving test on attempt " + test.getAttemptNo());
                createReviewAndOfferNextCourse(lc);
                if (lc.getEnrolmentId() != null) {
                    enrolmentService.tryCompleteEnrolment(lc.getEnrolmentId());
                }
            } else if (test.getStatus() == RtoTestStatus.FAILED || test.getStatus() == RtoTestStatus.ABSENT) {
                lc.setDlAttempts(Math.max(lc.getDlAttempts(), test.getAttemptNo()));
                releaseTestCarSafely(test, lc);
                transitionStage(lc, LicenceStage.RETEST_NEEDED,
                        "Driving test " + test.getStatus() + " on attempt " + test.getAttemptNo());

                int retestGapDays = settingService.getInt("retest_gap_days", 7);
                LocalDate baseDate = BusinessTime.today();
                LocalDate testDate = BusinessTime.toBusinessDate(test.getSlotAt());
                if (testDate.isAfter(baseDate)) {
                    baseDate = testDate;
                }
                LocalDate candidate = baseDate.plusDays(retestGapDays);
                if (lc.getLlExpiresOn() != null && !candidate.isAfter(lc.getLlExpiresOn())) {
                    suggestedRetestDate = candidate;
                    // L18: persist suggested retest date on the failed/absent test row.
                    test.setSuggestedRetestOn(suggestedRetestDate);
                }

                notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.SMS,
                        "LEARNER",
                        lc.getLearnerName(),
                        lc.getLearnerPhone(),
                        lc.getLearnerEmail(),
                        "RETEST_EXTRA_LESSONS_OFFER",
                        "Extra practice before your retest",
                        "Sorry to hear about your test result. Extra practice lessons are available before your next driving test"
                                + (suggestedRetestDate != null ? " (suggested date: " + suggestedRetestDate + ")." : "."),
                        NotificationPriority.NORMAL,
                        "RTO_TEST",
                        test.getId(),
                        "RETEST_OFFER:" + test.getId(),
                        now
                ));
            } else if (NOT_AN_ATTEMPT.contains(test.getStatus())) {
                releaseTestCarSafely(test, lc);
                lc.setDlTestAt(null);
                transitionStage(lc, lc.getDlAttempts() > 0 ? LicenceStage.RETEST_NEEDED : LicenceStage.LL_ISSUED,
                        "Driving test booking " + test.getStatus());
            }
        } else if (test.getTestType() == RtoTestType.LEARNER_LICENCE) {
            if (test.getStatus() == RtoTestStatus.PASSED) {
                int waitDays = settingService.getInt("ll_wait_days", 30);
                int validMonths = settingService.getInt("ll_valid_months", 6);
                lc.setLlNumber(req.llNumber().trim());
                lc.setLlIssuedOn(req.llIssuedOn());
                lc.setDlEligibleOn(req.llIssuedOn().plusDays(waitDays));
                lc.setLlExpiresOn(req.llIssuedOn().plusMonths(validMonths));
                transitionStage(lc, LicenceStage.LL_ISSUED,
                        "Passed learner's licence test; LL issued: " + lc.getLlNumber());
            } else if (test.getStatus() == RtoTestStatus.FAILED || test.getStatus() == RtoTestStatus.ABSENT) {
                transitionStage(lc, LicenceStage.RETEST_NEEDED,
                        "Learner licence test " + test.getStatus() + " on attempt " + test.getAttemptNo());
            } else if (NOT_AN_ATTEMPT.contains(test.getStatus())) {
                lc.setLlTestAt(null);
                transitionStage(lc, LicenceStage.LL_APPLIED, "Learner licence test booking " + test.getStatus());
            }
        }

        RtoTest saved = rtoTestRepository.save(test);

        eventPublisher.publishEvent(new RtoTestResultRecorded(
                saved.getId(),
                lc.getId(),
                lc.getLearnerId(),
                lc.getLearnerName(),
                lc.getVehicleType().name(),
                saved.getTestType().name(),
                saved.getAttemptNo(),
                saved.getStatus().name(),
                passedFirstTry,
                BusinessTime.toBusinessDate(saved.getSlotAt()),
                now
        ));

        return rtoTestMapper.toResponse(saved, null, suggestedRetestDate);
    }

    private void releaseTestCarSafely(RtoTest test, LicenceCase lc) {
        lc.setTestVehicleId(null);
        lc.setTestVehicleCode(null);
        if (test.getTestLessonId() == null) {
            return;
        }
        // Only called when a real testLessonId was held by Training.
        trainingApi.releaseTestCar(test.getTestLessonId(), "RTO test status: " + test.getStatus());
    }

    private boolean includesTestCar(LicenceCase lc) {
        if (lc.getEnrolmentId() == null) {
            return false;
        }
        return enrolmentRepository.findById(lc.getEnrolmentId())
                .map(e -> Boolean.TRUE.equals(e.getIncludesTestCar()))
                .orElse(false);
    }

    private void transitionStage(LicenceCase lc, LicenceStage toStage, String note) {
        LicenceStage from = lc.getStage();
        lc.setStage(toStage);
        LicenceCase saved = licenceCaseRepository.save(lc);
        if (from != toStage) {
            stageLogRepository.save(LicenceStageLog.builder()
                    .licenceCaseId(saved.getId())
                    .learnerId(saved.getLearnerId())
                    .fromStage(from.name())
                    .toStage(toStage.name())
                    .note(note)
                    .changedByEmail(currentUserProvider.currentEmailOrNull())
                    .build());
        }
        learnerRepository.findById(saved.getLearnerId()).ifPresent(l -> {
            l.setLicenceStage(saved.getStage().name());
            l.setLlExpiresOn(saved.getLlExpiresOn());
            learnerRepository.save(l);
        });
        eventPublisher.publishEvent(new LearnerLicenceChanged(
                saved.getLearnerId(),
                saved.getId(),
                saved.getVehicleType().name(),
                saved.getStage().name(),
                saved.getLlNumber(),
                saved.getLlIssuedOn(),
                saved.getDlEligibleOn(),
                saved.getLlExpiresOn(),
                saved.getDlNumber(),
                saved.getDlIssuedOn(),
                Instant.now()
        ));
    }

    private void createReviewAndOfferNextCourse(LicenceCase lc) {
        String nextCode = null;
        String nextName = null;
        if (lc.getEnrolmentId() != null) {
            Optional<Enrolment> enrolment = enrolmentRepository.findById(lc.getEnrolmentId());
            if (enrolment.isPresent()) {
                Optional<Course> course = courseRepository.findByCode(enrolment.get().getCourseCode());
                if (course.isPresent() && course.get().getNextCourseCode() != null) {
                    nextCode = course.get().getNextCourseCode();
                    nextName = courseRepository.findByCode(nextCode).map(Course::getName).orElse(null);
                }
            }
        }
        Review review = Review.builder()
                .learnerId(lc.getLearnerId())
                .learnerName(lc.getLearnerName())
                .courseName(lc.getCourseName())
                .requestedAt(Instant.now())
                .offeredCourseCode(nextCode)
                .offeredCourseName(nextName)
                .offerStatus(ReviewOfferStatus.OFFERED)
                .build();
        reviewRepository.save(review);

        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.SMS,
                "LEARNER",
                lc.getLearnerName(),
                lc.getLearnerPhone(),
                lc.getLearnerEmail(),
                "REVIEW_REQUEST",
                "Congratulations on passing your driving test!",
                "Congratulations! Please share a quick review of your experience with FirstGear"
                        + (nextName != null ? " and check out our " + nextName + " offer." : "."),
                NotificationPriority.NORMAL,
                "LICENCE_CASE",
                lc.getId(),
                "REVIEW_REQUEST:" + lc.getId(),
                Instant.now()
        ));
    }

    private String trimOrNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
