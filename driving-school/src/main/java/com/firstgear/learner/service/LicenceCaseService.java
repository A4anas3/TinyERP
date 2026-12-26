package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.AddGovernmentFeeRequest;
import com.firstgear.learner.dto.request.UpdateLicenceCaseRequest;
import com.firstgear.learner.dto.response.GovernmentFeeResponse;
import com.firstgear.learner.dto.response.GovernmentFeeSubmittedResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.entity.GovernmentFee;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.mapper.LicenceCaseMapper;
import com.firstgear.learner.repository.GovernmentFeeRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.GovernmentFeeAdded;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class LicenceCaseService {

    private static final Set<LicenceStage> STAGES_BEFORE_LL_ISSUED = EnumSet.of(
            LicenceStage.DOCS_PENDING,
            LicenceStage.DOCS_COLLECTED,
            LicenceStage.LL_APPLIED,
            LicenceStage.LL_TEST_BOOKED,
            LicenceStage.LL_EXPIRED,
            LicenceStage.RETEST_NEEDED
    );

    private static final Set<LicenceStage> FINISHED_STAGES = EnumSet.of(
            LicenceStage.PASSED,
            LicenceStage.DL_ISSUED,
            LicenceStage.CLOSED
    );
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "updatedAt", "stage", "llExpiresOn", "dlEligibleOn", "dlTestAt", "llTestAt", "learnerName"
    );

    /**
     * L29: allowed manual stage transitions. Same-stage updates are always permitted.
     */
    private static final Map<LicenceStage, Set<LicenceStage>> ALLOWED_TRANSITIONS = buildAllowedTransitions();

    private static Map<LicenceStage, Set<LicenceStage>> buildAllowedTransitions() {
        Map<LicenceStage, Set<LicenceStage>> map = new EnumMap<>(LicenceStage.class);
        map.put(LicenceStage.DOCS_PENDING, EnumSet.of(LicenceStage.DOCS_COLLECTED, LicenceStage.CLOSED));
        map.put(LicenceStage.DOCS_COLLECTED, EnumSet.of(LicenceStage.DOCS_PENDING, LicenceStage.LL_APPLIED, LicenceStage.CLOSED));
        map.put(LicenceStage.LL_APPLIED, EnumSet.of(LicenceStage.LL_TEST_BOOKED, LicenceStage.LL_ISSUED, LicenceStage.CLOSED));
        map.put(LicenceStage.LL_TEST_BOOKED, EnumSet.of(LicenceStage.LL_APPLIED, LicenceStage.LL_ISSUED, LicenceStage.RETEST_NEEDED, LicenceStage.CLOSED));
        map.put(LicenceStage.LL_ISSUED, EnumSet.of(LicenceStage.DL_TEST_BOOKED, LicenceStage.LL_EXPIRED, LicenceStage.CLOSED));
        map.put(LicenceStage.DL_TEST_BOOKED, EnumSet.of(LicenceStage.LL_ISSUED, LicenceStage.PASSED, LicenceStage.RETEST_NEEDED, LicenceStage.LL_EXPIRED, LicenceStage.CLOSED));
        map.put(LicenceStage.RETEST_NEEDED, EnumSet.of(LicenceStage.LL_TEST_BOOKED, LicenceStage.DL_TEST_BOOKED, LicenceStage.LL_ISSUED, LicenceStage.LL_EXPIRED, LicenceStage.CLOSED));
        map.put(LicenceStage.PASSED, EnumSet.of(LicenceStage.DL_ISSUED, LicenceStage.CLOSED));
        map.put(LicenceStage.DL_ISSUED, EnumSet.of(LicenceStage.CLOSED));
        // L12: a renewed learner's licence can reopen an expired case.
        map.put(LicenceStage.LL_EXPIRED, EnumSet.of(LicenceStage.LL_ISSUED, LicenceStage.CLOSED));
        map.put(LicenceStage.CLOSED, EnumSet.noneOf(LicenceStage.class));
        return map;
    }

    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final LearnerRepository learnerRepository;
    private final GovernmentFeeRepository governmentFeeRepository;
    private final LicenceCaseMapper licenceCaseMapper;
    private final EnrolmentService enrolmentService;
    private final SettingService settingService;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    public LicenceCaseService(LicenceCaseRepository licenceCaseRepository,
                              LicenceStageLogRepository stageLogRepository,
                              LearnerRepository learnerRepository,
                              GovernmentFeeRepository governmentFeeRepository,
                              LicenceCaseMapper licenceCaseMapper,
                              EnrolmentService enrolmentService,
                              SettingService settingService,
                              CurrentUserProvider currentUserProvider,
                              ApplicationEventPublisher eventPublisher) {
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.learnerRepository = learnerRepository;
        this.governmentFeeRepository = governmentFeeRepository;
        this.licenceCaseMapper = licenceCaseMapper;
        this.enrolmentService = enrolmentService;
        this.settingService = settingService;
        this.currentUserProvider = currentUserProvider;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public PageResponse<LicenceCaseResponse> list(String q, LicenceStage stage, Integer expiringInDays, Pageable pageable) {
        SortValidator.validate(pageable, ALLOWED_SORT_FIELDS);
        // Keep page boundaries stable when several cases share a timestamp.
        if (pageable.isPaged() && pageable.getSort().getOrderFor("id") == null) {
            pageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                    pageable.getSort().and(Sort.by("id")));
        }
        boolean filterByExpiry = expiringInDays != null;
        LocalDate expiresOnOrBefore = filterByExpiry ? BusinessTime.today().plusDays(expiringInDays) : LocalDate.EPOCH;
        Page<LicenceCase> page = licenceCaseRepository.search(
                q == null ? "" : q.strip(), stage, filterByExpiry, expiresOnOrBefore, pageable);
        return PageResponse.from(page.map(licenceCaseMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public LicenceCaseResponse getDetail(UUID id) {
        return licenceCaseMapper.toResponse(findById(id));
    }

    @Transactional
    public LicenceCaseResponse update(UUID id, UpdateLicenceCaseRequest req) {
        LicenceCase lc = findById(id);
        if (!lc.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Licence case was modified by someone else. Please refresh.");
        }

        LocalDate today = BusinessTime.today();
        // L29: reject future issue dates and expiry before issue date.
        if (req.llIssuedOn() != null && req.llIssuedOn().isAfter(today)) {
            throw new BadRequestException("INVALID_LICENCE_DATE", "Learner's licence issue date cannot be in the future.");
        }
        if (req.dlIssuedOn() != null && req.dlIssuedOn().isAfter(today)) {
            throw new BadRequestException("INVALID_LICENCE_DATE", "Driving licence issue date cannot be in the future.");
        }

        String actorEmail = currentUserProvider.require().email();
        LicenceStage previousStage = lc.getStage();

        if (req.handledBy() != null) {
            lc.setHandledBy(req.handledBy());
        }
        if (req.llApplicationNo() != null) {
            lc.setLlApplicationNo(trimOrNull(req.llApplicationNo()));
        }
        if (req.llNumber() != null) {
            lc.setLlNumber(trimOrNull(req.llNumber()));
        }

        boolean newIssueDate = req.llIssuedOn() != null && !req.llIssuedOn().equals(lc.getLlIssuedOn());
        LicenceStage targetStage = previousStage;

        if (newIssueDate) {
            int waitDays = settingService.getInt("ll_wait_days", 30);
            int validMonths = settingService.getInt("ll_valid_months", 6);
            LocalDate newExpiry = req.llExpiresOn() != null
                    ? req.llExpiresOn()
                    : req.llIssuedOn().plusMonths(validMonths);
            if (newExpiry.isBefore(req.llIssuedOn())) {
                throw new BadRequestException("INVALID_LICENCE_DATE",
                        "Learner's licence expiry date cannot be before issue date.");
            }
            lc.setLlIssuedOn(req.llIssuedOn());
            lc.setDlEligibleOn(req.llIssuedOn().plusDays(waitDays));
            lc.setLlExpiresOn(newExpiry);
            if (req.stage() == null && STAGES_BEFORE_LL_ISSUED.contains(lc.getStage())
                    && !newExpiry.isBefore(today)) {
                targetStage = LicenceStage.LL_ISSUED;
            }
        } else if (req.llExpiresOn() != null) {
            if (lc.getLlIssuedOn() != null && req.llExpiresOn().isBefore(lc.getLlIssuedOn())) {
                throw new BadRequestException("INVALID_LICENCE_DATE",
                        "Learner's licence expiry date cannot be before issue date.");
            }
            lc.setLlExpiresOn(req.llExpiresOn());
        }

        if (req.dlNumber() != null) {
            lc.setDlNumber(trimOrNull(req.dlNumber()));
        }
        if (req.dlIssuedOn() != null) {
            lc.setDlIssuedOn(req.dlIssuedOn());
            if (req.stage() == null) {
                targetStage = LicenceStage.DL_ISSUED;
            }
        }
        if (req.stage() != null) {
            targetStage = req.stage();
        }

        if (targetStage != previousStage) {
            Set<LicenceStage> allowed = ALLOWED_TRANSITIONS.getOrDefault(previousStage, Set.of());
            if (!allowed.contains(targetStage)) {
                throw new ConflictException("INVALID_STAGE_TRANSITION",
                        "Cannot move licence case from " + previousStage + " to " + targetStage + ".");
            }
            lc.setStage(targetStage);
        }

        LicenceCase saved = licenceCaseRepository.saveAndFlush(lc);

        if (saved.getStage() != previousStage) {
            stageLogRepository.save(LicenceStageLog.builder()
                    .licenceCaseId(saved.getId())
                    .learnerId(saved.getLearnerId())
                    .fromStage(previousStage.name())
                    .toStage(saved.getStage().name())
                    .note(trimOrNull(req.note()))
                    .changedByEmail(actorEmail)
                    .build());
        }

        learnerRepository.findById(saved.getLearnerId()).ifPresent(learner -> {
            learner.setLicenceStage(saved.getStage().name());
            learner.setLlExpiresOn(saved.getLlExpiresOn());
            learnerRepository.save(learner);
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

        if (FINISHED_STAGES.contains(saved.getStage()) && saved.getEnrolmentId() != null) {
            enrolmentService.tryCompleteEnrolment(saved.getEnrolmentId());
        }

        return licenceCaseMapper.toResponse(saved);
    }

    /**
     * Records a government fee paid to the RTO and emits GovernmentFeeAdded for finance.
     * Idempotent by requestKey (L23); mismatched reuse returns 409.
     */
    @Transactional
    public GovernmentFeeSubmittedResponse addGovernmentFee(UUID licenceCaseId, AddGovernmentFeeRequest req) {
        LicenceCase lc = findById(licenceCaseId);
        String requestKey = req.requestKey().trim();
        String description = req.description().trim();

        Optional<GovernmentFee> existingOpt = governmentFeeRepository.findByRequestKey(requestKey);
        if (existingOpt.isPresent()) {
            GovernmentFee existing = existingOpt.get();
            boolean samePayload = existing.getLicenceCaseId().equals(lc.getId())
                    && existing.getAmount().compareTo(req.amount()) == 0
                    && existing.getDescription().equals(description)
                    && existing.getPaidOn().equals(req.paidOn());
            if (!samePayload) {
                throw new ConflictException("REQUEST_KEY_CONFLICT",
                        "This requestKey was already used for a different government fee.");
            }
            return new GovernmentFeeSubmittedResponse(
                    existing.getId(),
                    existing.getLicenceCaseId(),
                    existing.getLearnerId(),
                    existing.getDescription(),
                    existing.getAmount(),
                    existing.getPaidOn(),
                    existing.getSourceRef()
            );
        }

        Learner learner = learnerRepository.findById(lc.getLearnerId())
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        String actorEmail = currentUserProvider.require().email();
        UUID feeId = UUID.randomUUID();
        String sourceRef = "GOV_FEE:" + lc.getId() + ":" + feeId;

        GovernmentFee saved = governmentFeeRepository.save(GovernmentFee.builder()
                .licenceCaseId(lc.getId())
                .learnerId(learner.getId())
                .description(description)
                .amount(req.amount())
                .paidOn(req.paidOn())
                .requestKey(requestKey)
                .sourceRef(sourceRef)
                .build());

        eventPublisher.publishEvent(new GovernmentFeeAdded(
                saved.getId(),
                lc.getId(),
                learner.getId(),
                learner.getFullName(),
                learner.getPhone(),
                learner.getEmail(),
                learner.getCurrentCourseCode(),
                lc.getCourseName(),
                description,
                req.amount(),
                req.paidOn(),
                sourceRef,
                actorEmail
        ));

        return new GovernmentFeeSubmittedResponse(
                saved.getId(), lc.getId(), learner.getId(), description, req.amount(), req.paidOn(), sourceRef);
    }

    /**
     * L31: list government fees submitted for a licence case.
     */
    @Transactional(readOnly = true)
    public List<GovernmentFeeResponse> listGovernmentFees(UUID licenceCaseId) {
        findById(licenceCaseId);
        return governmentFeeRepository.findByLicenceCaseIdOrderByCreatedAtDesc(licenceCaseId).stream()
                .map(gf -> new GovernmentFeeResponse(
                        gf.getId(),
                        gf.getLicenceCaseId(),
                        gf.getLearnerId(),
                        gf.getDescription(),
                        gf.getAmount(),
                        gf.getPaidOn(),
                        gf.getRequestKey(),
                        gf.getSourceRef(),
                        gf.getCreatedByEmail(),
                        gf.getCreatedAt()
                ))
                .toList();
    }

    private LicenceCase findById(UUID id) {
        return licenceCaseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("LICENCE_CASE_NOT_FOUND", "Licence case not found."));
    }

    private String trimOrNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
