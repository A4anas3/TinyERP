package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.AddGovernmentFeeRequest;
import com.firstgear.learner.dto.request.UpdateLicenceCaseRequest;
import com.firstgear.learner.dto.response.GovernmentFeeSubmittedResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.mapper.LicenceCaseMapper;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.GovernmentFeeAdded;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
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

    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final LearnerRepository learnerRepository;
    private final LicenceCaseMapper licenceCaseMapper;
    private final SettingService settingService;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    public LicenceCaseService(LicenceCaseRepository licenceCaseRepository,
                              LicenceStageLogRepository stageLogRepository,
                              LearnerRepository learnerRepository,
                              LicenceCaseMapper licenceCaseMapper,
                              SettingService settingService,
                              CurrentUserProvider currentUserProvider,
                              ApplicationEventPublisher eventPublisher) {
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.learnerRepository = learnerRepository;
        this.licenceCaseMapper = licenceCaseMapper;
        this.settingService = settingService;
        this.currentUserProvider = currentUserProvider;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public PageResponse<LicenceCaseResponse> list(LicenceStage stage, Integer expiringInDays, Pageable pageable) {
        LocalDate expiresOnOrBefore = expiringInDays == null ? null : BusinessTime.today().plusDays(expiringInDays);
        Page<LicenceCase> page = licenceCaseRepository.search(stage, expiresOnOrBefore, pageable);
        return PageResponse.from(page.map(licenceCaseMapper::toResponse));
    }

    @Transactional
    public LicenceCaseResponse update(UUID id, UpdateLicenceCaseRequest req) {
        LicenceCase lc = findById(id);
        if (!lc.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Licence case was modified by someone else. Please refresh.");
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
        // Recalculate only for a new issue date, so that resending it does not undo an expiry corrected by staff.
        boolean newIssueDate = req.llIssuedOn() != null && !req.llIssuedOn().equals(lc.getLlIssuedOn());
        if (newIssueDate) {
            lc.setLlIssuedOn(req.llIssuedOn());
            int waitDays = settingService.getInt("ll_wait_days", 30);
            int validMonths = settingService.getInt("ll_valid_months", 6);
            lc.setDlEligibleOn(req.llIssuedOn().plusDays(waitDays));
            // Allow staff to override expiry if provided; otherwise compute issued + validMonths
            lc.setLlExpiresOn(req.llExpiresOn() != null
                    ? req.llExpiresOn()
                    : req.llIssuedOn().plusMonths(validMonths));
            // LL_EXPIRED and RETEST_NEEDED are included: a newly issued licence reopens the case, and the reminder job
            // skips expired cases, so leaving the stage unchanged would let the new licence run out unnoticed.
            if (req.stage() == null && STAGES_BEFORE_LL_ISSUED.contains(lc.getStage())
                    && !lc.getLlExpiresOn().isBefore(BusinessTime.today())) {
                lc.setStage(LicenceStage.LL_ISSUED);
            }
        } else if (req.llExpiresOn() != null) {
            lc.setLlExpiresOn(req.llExpiresOn());
        }

        if (req.dlNumber() != null) {
            lc.setDlNumber(trimOrNull(req.dlNumber()));
        }
        if (req.dlIssuedOn() != null) {
            lc.setDlIssuedOn(req.dlIssuedOn());
            if (req.stage() == null) {
                lc.setStage(LicenceStage.DL_ISSUED);
            }
        }
        if (req.stage() != null) {
            lc.setStage(req.stage());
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

        return licenceCaseMapper.toResponse(saved);
    }

    /**
     * Records a government fee paid to the RTO and emits GovernmentFeeAdded for finance.
     * Never mixed with the school's own fee or GST.
     */
    @Transactional
    public GovernmentFeeSubmittedResponse addGovernmentFee(UUID licenceCaseId, AddGovernmentFeeRequest req) {
        LicenceCase lc = findById(licenceCaseId);
        Learner learner = learnerRepository.findById(lc.getLearnerId())
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        String actorEmail = currentUserProvider.require().email();
        UUID feeId = UUID.randomUUID();
        String sourceRef = "GOV_FEE:" + lc.getId() + ":" + feeId;

        eventPublisher.publishEvent(new GovernmentFeeAdded(
                feeId,
                lc.getId(),
                learner.getId(),
                learner.getFullName(),
                learner.getPhone(),
                learner.getEmail(),
                learner.getCurrentCourseCode(),
                lc.getCourseName(),
                req.description().trim(),
                req.amount(),
                req.paidOn(),
                sourceRef,
                actorEmail
        ));

        return new GovernmentFeeSubmittedResponse(
                feeId, lc.getId(), learner.getId(), req.description().trim(), req.amount(), req.paidOn(), sourceRef);
    }

    private LicenceCase findById(UUID id) {
        return licenceCaseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("LICENCE_CASE_NOT_FOUND", "Licence case not found."));
    }

    private String trimOrNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
