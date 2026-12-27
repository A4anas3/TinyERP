package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.MockReadinessChanged;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.SettingService;
import com.firstgear.training.progress.dto.request.StartMockTestRequest;
import com.firstgear.training.progress.dto.request.SubmitMockTestRequest;
import com.firstgear.training.progress.dto.response.MockTestPaperResponse;
import com.firstgear.training.progress.dto.response.MockTestResultResponse;
import com.firstgear.training.progress.dto.response.MockTestSummaryResponse;
import com.firstgear.training.progress.dto.response.ReadinessResponse;
import com.firstgear.training.progress.entity.MockAnswer;
import com.firstgear.training.progress.entity.MockTest;
import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Question;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import com.firstgear.training.progress.entity.Readiness;
import com.firstgear.training.progress.repository.MockAnswerRepository;
import com.firstgear.training.progress.repository.MockTestRepository;
import com.firstgear.training.progress.repository.QuestionRepository;
import com.firstgear.training.progress.repository.ReadinessRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class MockTestService {

    private static final Duration SUBMIT_GRACE = Duration.ofSeconds(30);
    private static final Set<String> ALLOWED_TEST_SORTS = Set.of("startedAt", "submittedAt", "scorePercent", "status");
    private static final Sort DEFAULT_TEST_SORT = Sort.by(Sort.Order.desc("startedAt"));
    private static final Set<String> ALLOWED_READINESS_SORTS =
            Set.of("learnerName", "mockReady", "lastScorePercent", "lastTestAt", "testsTaken");
    private static final Sort DEFAULT_READINESS_SORT = Sort.by(
            Sort.Order.asc("mockReady"), Sort.Order.desc("lastTestAt"), Sort.Order.asc("learnerName"));

    private final MockTestRepository mockTestRepository;
    private final MockAnswerRepository mockAnswerRepository;
    private final QuestionRepository questionRepository;
    private final ReadinessRepository readinessRepository;
    private final ProgressSupport support;
    private final CurrentUserProvider currentUserProvider;
    private final SettingService settingService;
    private final ApplicationEventPublisher eventPublisher;
    private final TransactionTemplate requiresNewTx;

    public MockTestService(MockTestRepository mockTestRepository,
                           MockAnswerRepository mockAnswerRepository,
                           QuestionRepository questionRepository,
                           ReadinessRepository readinessRepository,
                           ProgressSupport support,
                           CurrentUserProvider currentUserProvider,
                           SettingService settingService,
                           ApplicationEventPublisher eventPublisher,
                           PlatformTransactionManager transactionManager) {
        this.mockTestRepository = mockTestRepository;
        this.mockAnswerRepository = mockAnswerRepository;
        this.questionRepository = questionRepository;
        this.readinessRepository = readinessRepository;
        this.support = support;
        this.currentUserProvider = currentUserProvider;
        this.settingService = settingService;
        this.eventPublisher = eventPublisher;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional
    public MockTestPaperResponse start(StartMockTestRequest request) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        ProgressVehicleType vehicleType = request.vehicleType();
        Instant now = Instant.now();

        Optional<MockTest> existingOpt = mockTestRepository.findByLearnerIdAndVehicleTypeAndStatus(
                learnerId, vehicleType, MockTestStatus.STARTED);
        if (existingOpt.isPresent()) {
            MockTest existing = existingOpt.get();
            if (!now.isAfter(existing.getExpiresAt().plus(SUBMIT_GRACE))) {
                List<MockAnswer> answers = mockAnswerRepository.findByMockTestIdOrderByQuestionNoAsc(existing.getId());
                return toPaperResponse(existing, answers);
            }
            existing.setStatus(MockTestStatus.EXPIRED);
            mockTestRepository.saveAndFlush(existing);
        }

        int desiredCount = Math.max(1, settingService.getInt("mock_question_count", 15));
        int passPercent = settingService.getInt("mock_pass_percent", 60);
        int timeLimitMinutes = Math.max(1, settingService.getInt("mock_time_limit_minutes", 15));

        List<QuestionVehicleType> allowedTypes = List.of(
                QuestionVehicleType.ANY,
                vehicleType == ProgressVehicleType.CAR ? QuestionVehicleType.CAR : QuestionVehicleType.SCOOTER
        );
        List<Question> pool = new ArrayList<>(questionRepository.findActiveForVehicleTypes(allowedTypes));
        if (pool.isEmpty()) {
            throw new ConflictException("NO_QUESTIONS_AVAILABLE", "No active mock test questions are available.");
        }
        Collections.shuffle(pool);
        int actualCount = Math.min(desiredCount, pool.size());
        List<Question> chosen = pool.subList(0, actualCount);

        String learnerName = support.resolveLearnerName(learnerId, vehicleType).orElse("Learner");
        MockTest test = new MockTest();
        test.setLearnerId(learnerId);
        test.setLearnerName(learnerName);
        test.setVehicleType(vehicleType);
        test.setStatus(MockTestStatus.STARTED);
        test.setStartedAt(now);
        test.setExpiresAt(now.plus(Duration.ofMinutes(timeLimitMinutes)));
        test.setQuestionCount(actualCount);
        test.setPassPercent(passPercent);
        MockTest savedTest = mockTestRepository.saveAndFlush(test);

        List<MockAnswer> answers = new ArrayList<>(actualCount);
        for (int i = 0; i < actualCount; i++) {
            Question q = chosen.get(i);
            MockAnswer a = new MockAnswer();
            a.setMockTestId(savedTest.getId());
            a.setQuestionNo(i + 1);
            a.setQuestionId(q.getId());
            a.setQuestionText(q.getQuestionText());
            a.setPicturePath(q.getPicturePath());
            a.setOption1(q.getOption1());
            a.setOption2(q.getOption2());
            a.setOption3(q.getOption3());
            a.setOption4(q.getOption4());
            a.setCorrectOption(q.getCorrectOption());
            a.setExplanation(q.getExplanation());
            answers.add(a);
        }
        List<MockAnswer> savedAnswers = mockAnswerRepository.saveAllAndFlush(answers);
        return toPaperResponse(savedTest, savedAnswers);
    }

    @Transactional(readOnly = true)
    public PageResponse<MockTestSummaryResponse> listMyTests(ProgressVehicleType vehicleType,
                                                             MockTestStatus status,
                                                             Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_TEST_SORTS, DEFAULT_TEST_SORT);
        Specification<MockTest> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("learnerId"), learnerId));
            if (vehicleType != null) {
                predicates.add(cb.equal(root.get("vehicleType"), vehicleType));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<MockTestSummaryResponse> page = mockTestRepository.findAll(spec, safe).map(MockTestService::toSummary);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public Object getMyTest(UUID id) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        MockTest test = mockTestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MOCK_TEST_NOT_FOUND", "Mock test not found."));
        if (!test.getLearnerId().equals(learnerId)) {
            throw new ForbiddenException("FORBIDDEN", "You can access only your own mock tests.");
        }
        if (test.getStatus() == MockTestStatus.STARTED) {
            List<MockAnswer> answers = mockAnswerRepository.findByMockTestIdOrderByQuestionNoAsc(test.getId());
            return toPaperResponse(test, answers);
        }
        if (test.getStatus() == MockTestStatus.SUBMITTED) {
            List<MockAnswer> answers = mockAnswerRepository.findByMockTestIdOrderByQuestionNoAsc(test.getId());
            Readiness r = readinessRepository.findByLearnerIdAndVehicleType(learnerId, test.getVehicleType())
                    .orElse(null);
            return toResultResponse(test, answers, r != null && r.isMockReady(), r != null ? r.getGoodInARow() : 0);
        }
        return toSummary(test);
    }

    @Transactional
    public MockTestResultResponse submit(UUID id, SubmitMockTestRequest request) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        MockTest test = mockTestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MOCK_TEST_NOT_FOUND", "Mock test not found."));
        if (!test.getLearnerId().equals(learnerId)) {
            throw new ForbiddenException("FORBIDDEN", "You can submit only your own mock tests.");
        }
        if (test.getStatus() == MockTestStatus.SUBMITTED) {
            throw new ConflictException("TEST_ALREADY_SUBMITTED", "This mock test has already been submitted.");
        }
        if (test.getStatus() == MockTestStatus.EXPIRED) {
            throw new ConflictException("TEST_EXPIRED", "This mock test has expired.");
        }
        Instant now = Instant.now();
        if (now.isAfter(test.getExpiresAt().plus(SUBMIT_GRACE))) {
            // Commit expiry in a separate transaction so throwing 409 does not roll it back.
            markExpiredInNewTx(test.getId());
            throw new ConflictException("TEST_EXPIRED", "Time is up. This mock test has expired and does not count.");
        }

        Map<Integer, Integer> chosenByNo = new HashMap<>();
        if (request != null && request.answers() != null) {
            for (SubmitMockTestRequest.AnswerItem item : request.answers()) {
                chosenByNo.put(item.questionNo(), item.chosenOption());
            }
        }

        List<MockAnswer> answers = mockAnswerRepository.findByMockTestIdOrderByQuestionNoAsc(test.getId());
        int correctCount = 0;
        for (MockAnswer a : answers) {
            Integer chosen = chosenByNo.get(a.getQuestionNo());
            boolean isCorrect = chosen != null && chosen == a.getCorrectOption();
            a.setChosenOption(chosen);
            a.setIsCorrect(isCorrect);
            if (isCorrect) {
                correctCount++;
            }
        }
        mockAnswerRepository.saveAllAndFlush(answers);

        int scorePercent = (int) Math.round((correctCount * 100.0) / test.getQuestionCount());
        boolean passed = scorePercent >= test.getPassPercent();

        test.setStatus(MockTestStatus.SUBMITTED);
        test.setSubmittedAt(now);
        test.setCorrectCount(correctCount);
        test.setScorePercent(scorePercent);
        test.setPassed(passed);
        MockTest savedTest = mockTestRepository.saveAndFlush(test);

        Readiness readiness = updateReadinessAndPublish(savedTest);
        return toResultResponse(savedTest, answers, readiness.isMockReady(), readiness.getGoodInARow());
    }

    @Transactional(readOnly = true)
    public PageResponse<ReadinessResponse> listReadiness(ProgressVehicleType vehicleType,
                                                         Boolean ready,
                                                         Boolean attempted,
                                                         String q,
                                                         Pageable pageable) {
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_READINESS_SORTS, DEFAULT_READINESS_SORT);
        Specification<Readiness> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (vehicleType != null) {
                predicates.add(cb.equal(root.get("vehicleType"), vehicleType));
            }
            if (ready != null) {
                predicates.add(cb.equal(root.get("mockReady"), ready));
            }
            if (attempted != null) {
                predicates.add(attempted ? cb.gt(root.get("testsTaken"), 0) : cb.equal(root.get("testsTaken"), 0));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        spec = spec.and(ProgressSupport.textSearch(q, "learnerName", "learnerPhone"));
        Page<ReadinessResponse> page = readinessRepository.findAll(spec, safe)
                .map(ProgressService::toReadinessResponse);
        return PageResponse.from(page);
    }

    private Readiness updateReadinessAndPublish(MockTest latestTest) {
        int readyPercent = settingService.getInt("mock_ready_percent", 80);
        int readyAttempts = Math.max(1, settingService.getInt("mock_ready_attempts", 3));

        List<MockTest> recent = mockTestRepository.findByLearnerIdAndVehicleTypeAndStatusOrderBySubmittedAtDesc(
                latestTest.getLearnerId(), latestTest.getVehicleType(), MockTestStatus.SUBMITTED,
                PageRequest.of(0, readyAttempts));

        int goodInARow = 0;
        for (MockTest t : recent) {
            if (t.getScorePercent() != null && t.getScorePercent() >= readyPercent) {
                goodInARow++;
            } else {
                break;
            }
        }
        boolean isReady = goodInARow >= readyAttempts;
        long totalTaken = mockTestRepository.countByLearnerIdAndVehicleTypeAndStatus(
                latestTest.getLearnerId(), latestTest.getVehicleType(), MockTestStatus.SUBMITTED);

        Readiness readiness = readinessRepository
                .findByLearnerIdAndVehicleType(latestTest.getLearnerId(), latestTest.getVehicleType())
                .orElseGet(() -> {
                    Readiness r = new Readiness();
                    r.setLearnerId(latestTest.getLearnerId());
                    r.setLearnerName(latestTest.getLearnerName());
                    r.setVehicleType(latestTest.getVehicleType());
                    return r;
                });
        readiness.setLearnerName(latestTest.getLearnerName());
        readiness.setMockReady(isReady);
        readiness.setLastScorePercent(latestTest.getScorePercent());
        readiness.setGoodInARow(goodInARow);
        readiness.setTestsTaken((int) totalTaken);
        readiness.setLastTestAt(latestTest.getSubmittedAt());
        Readiness saved = readinessRepository.saveAndFlush(readiness);

        // Rule 84: publish after every submitted test so the licence case keeps the latest score too.
        eventPublisher.publishEvent(new MockReadinessChanged(
                saved.getLearnerId(),
                saved.getVehicleType().name(),
                saved.isMockReady(),
                saved.getLastScorePercent(),
                saved.getGoodInARow(),
                saved.getLastTestAt()
        ));
        return saved;
    }

    private void markExpiredInNewTx(UUID testId) {
        requiresNewTx.executeWithoutResult(status -> mockTestRepository.findById(testId).ifPresent(t -> {
            if (t.getStatus() == MockTestStatus.STARTED) {
                t.setStatus(MockTestStatus.EXPIRED);
                mockTestRepository.saveAndFlush(t);
            }
        }));
    }

    private static MockTestSummaryResponse toSummary(MockTest t) {
        return new MockTestSummaryResponse(
                t.getId(), t.getVehicleType(), t.getStatus(), t.getStartedAt(), t.getExpiresAt(),
                t.getSubmittedAt(), t.getQuestionCount(), t.getCorrectCount(), t.getScorePercent(),
                t.getPassPercent(), t.getPassed()
        );
    }

    private static MockTestPaperResponse toPaperResponse(MockTest t, List<MockAnswer> answers) {
        List<MockTestPaperResponse.PaperQuestion> questions = answers.stream()
                .map(a -> new MockTestPaperResponse.PaperQuestion(
                        a.getQuestionNo(), a.getQuestionText(), a.getPicturePath(),
                        a.getOption1(), a.getOption2(), a.getOption3(), a.getOption4()))
                .toList();
        return new MockTestPaperResponse(
                t.getId(), t.getVehicleType(), t.getStatus(), t.getStartedAt(), t.getExpiresAt(),
                t.getQuestionCount(), t.getPassPercent(), questions
        );
    }

    private static MockTestResultResponse toResultResponse(MockTest t,
                                                           List<MockAnswer> answers,
                                                           boolean mockReady,
                                                           int goodInARow) {
        List<MockTestResultResponse.AnswerReview> review = answers.stream()
                .map(a -> new MockTestResultResponse.AnswerReview(
                        a.getQuestionNo(), a.getQuestionText(), a.getPicturePath(),
                        a.getOption1(), a.getOption2(), a.getOption3(), a.getOption4(),
                        a.getChosenOption(), a.getCorrectOption(), a.getIsCorrect(), a.getExplanation()))
                .toList();
        return new MockTestResultResponse(
                t.getId(), t.getVehicleType(), t.getStatus(), t.getStartedAt(), t.getExpiresAt(),
                t.getSubmittedAt(), t.getQuestionCount(), t.getCorrectCount(), t.getScorePercent(),
                t.getPassPercent(), t.getPassed(), mockReady, goodInARow, review
        );
    }
}
