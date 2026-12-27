package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.UpdateLearnerRequest;
import com.firstgear.learner.dto.response.ChildSummaryResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.dto.response.LearnerHistoryResponse;
import com.firstgear.learner.dto.response.LearnerSummaryResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.LicenceStageLogResponse;
import com.firstgear.learner.dto.response.MyLearnerResponse;
import com.firstgear.learner.dto.response.MyRtoTestResponse;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.mapper.EnrolmentMapper;
import com.firstgear.learner.mapper.LearnerMapper;
import com.firstgear.learner.mapper.LicenceCaseMapper;
import com.firstgear.learner.mapper.ReviewMapper;
import com.firstgear.learner.mapper.RtoTestMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.learner.repository.ReviewRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class LearnerService {

    private static final int DEFAULT_MIN_AGE = 18;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "updatedAt", "learnerNo", "fullName", "status", "licenceStage", "llExpiresOn", "feeDue"
    );

    private final LearnerRepository learnerRepository;
    private final EnquiryRepository enquiryRepository;
    private final CourseRepository courseRepository;
    private final EnrolmentRepository enrolmentRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final RtoTestRepository rtoTestRepository;
    private final ReviewRepository reviewRepository;
    private final LearnerMapper learnerMapper;
    private final EnrolmentMapper enrolmentMapper;
    private final LicenceCaseMapper licenceCaseMapper;
    private final RtoTestMapper rtoTestMapper;
    private final ReviewMapper reviewMapper;
    private final FileStorageService fileStorageService;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    public LearnerService(LearnerRepository learnerRepository,
                          EnquiryRepository enquiryRepository,
                          CourseRepository courseRepository,
                          EnrolmentRepository enrolmentRepository,
                          LicenceCaseRepository licenceCaseRepository,
                          LicenceStageLogRepository stageLogRepository,
                          RtoTestRepository rtoTestRepository,
                          ReviewRepository reviewRepository,
                          LearnerMapper learnerMapper,
                          EnrolmentMapper enrolmentMapper,
                          LicenceCaseMapper licenceCaseMapper,
                          RtoTestMapper rtoTestMapper,
                          ReviewMapper reviewMapper,
                          FileStorageService fileStorageService,
                          CurrentUserProvider currentUserProvider,
                          ApplicationEventPublisher eventPublisher) {
        this.learnerRepository = learnerRepository;
        this.enquiryRepository = enquiryRepository;
        this.courseRepository = courseRepository;
        this.enrolmentRepository = enrolmentRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.rtoTestRepository = rtoTestRepository;
        this.reviewRepository = reviewRepository;
        this.learnerMapper = learnerMapper;
        this.enrolmentMapper = enrolmentMapper;
        this.licenceCaseMapper = licenceCaseMapper;
        this.rtoTestMapper = rtoTestMapper;
        this.reviewMapper = reviewMapper;
        this.fileStorageService = fileStorageService;
        this.currentUserProvider = currentUserProvider;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public PageResponse<LearnerSummaryResponse> list(LearnerStatus status,
                                                     String licenceStage,
                                                     String q,
                                                     Pageable pageable) {
        SortValidator.validate(pageable, ALLOWED_SORT_FIELDS);
        String search = LikePatternUtil.escapeLike(q);
        String stage = (licenceStage == null || licenceStage.isBlank()) ? null : licenceStage.trim().toUpperCase(Locale.ROOT);
        Page<LearnerSummaryResponse> page = learnerRepository.searchSummaries(status, stage, search, pageable);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public LearnerDetailResponse getDetail(UUID id) {
        Learner learner = findById(id);
        return learnerMapper.toDetailResponse(learner, signedUrlOrNull(learner.getPhotoPath()));
    }

    /**
     * Partial PATCH (L3, L35): updates only non-null fields, checks min age if DOB changes,
     * syncs live copies on licence_case and open rto_tests (never modifying historical enrolment snapshots),
     * and publishes LearnerContactChanged.
     */
    @Transactional
    public LearnerDetailResponse update(UUID id, UpdateLearnerRequest req) {
        Learner learner = findById(id);
        if (!learner.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Learner record was modified by someone else. Please refresh.");
        }

        if (req.fullName() != null) {
            String trimmed = req.fullName().trim();
            if (trimmed.isEmpty()) {
                throw new BadRequestException("INVALID_NAME", "fullName cannot be blank.");
            }
            learner.setFullName(trimmed);
        }
        if (req.phone() != null) {
            learner.setPhone(req.phone().trim());
        }
        if (req.email() != null) {
            String email = normalizeEmail(req.email());
            if (email != null && !email.equalsIgnoreCase(learner.getEmail() == null ? "" : learner.getEmail())) {
                learnerRepository.findByEmailIgnoreCase(email).ifPresent(other -> {
                    if (!other.getId().equals(learner.getId())) {
                        throw new ConflictException("EMAIL_IN_USE", "Another learner already uses this email.");
                    }
                });
            }
            learner.setEmail(email);
        }
        if (req.dateOfBirth() != null) {
            LocalDate dob = req.dateOfBirth();
            LocalDate today = BusinessTime.today();
            if (dob.isAfter(today)) {
                throw new BadRequestException("INVALID_DOB", "dateOfBirth cannot be in the future.");
            }
            int minAge = DEFAULT_MIN_AGE;
            if (learner.getCurrentCourseCode() != null) {
                minAge = courseRepository.findByCode(learner.getCurrentCourseCode())
                        .map(Course::getMinAge)
                        .orElse(DEFAULT_MIN_AGE);
            }
            if (Period.between(dob, today).getYears() < minAge) {
                throw new BadRequestException("MIN_AGE_NOT_MET",
                        "Learner must be at least " + minAge + " years old.");
            }
            learner.setDateOfBirth(dob);
        }
        if (req.gender() != null) {
            learner.setGender(trimOrNull(req.gender()));
        }
        if (req.address() != null) {
            learner.setAddress(trimOrNull(req.address()));
        }
        if (req.pickupRequired() != null) {
            learner.setPickupRequired(req.pickupRequired());
        }
        if (req.pickupAddress() != null) {
            learner.setPickupAddress(trimOrNull(req.pickupAddress()));
        }
        if (req.pickupArea() != null) {
            learner.setPickupArea(trimOrNull(req.pickupArea()));
        }
        if (req.pickupLat() != null) {
            learner.setPickupLat(req.pickupLat());
        }
        if (req.pickupLng() != null) {
            learner.setPickupLng(req.pickupLng());
        }
        if (req.wantsWomanInstructor() != null) {
            learner.setWantsWomanInstructor(req.wantsWomanInstructor());
        }
        if (req.parentName() != null) {
            learner.setParentName(trimOrNull(req.parentName()));
        }
        if (req.parentPhone() != null) {
            learner.setParentPhone(trimOrNull(req.parentPhone()));
        }
        if (req.parentEmail() != null) {
            learner.setParentEmail(normalizeEmail(req.parentEmail()));
        }
        if (req.parentCanView() != null) {
            learner.setParentCanView(req.parentCanView());
        }

        Learner saved = learnerRepository.saveAndFlush(learner);

        // Update live copies within learner schema (NOT enrolment snapshots!)
        List<LicenceCase> cases = licenceCaseRepository.findByLearnerId(saved.getId());
        for (LicenceCase lc : cases) {
            lc.setLearnerName(saved.getFullName());
            lc.setLearnerPhone(saved.getPhone());
            lc.setLearnerEmail(saved.getEmail());
        }
        licenceCaseRepository.saveAll(cases);

        List<RtoTest> tests = rtoTestRepository.findByLearnerIdOrderBySlotAtDesc(saved.getId());
        for (RtoTest t : tests) {
            if (t.getStatus() == RtoTestStatus.BOOKED) {
                t.setLearnerName(saved.getFullName());
                t.setLearnerPhone(saved.getPhone());
            }
        }
        rtoTestRepository.saveAll(tests);

        eventPublisher.publishEvent(new LearnerContactChanged(
                saved.getId(),
                saved.getFullName(),
                saved.getPhone(),
                saved.getEmail(),
                saved.getAddress(),
                saved.getParentName(),
                saved.getParentPhone(),
                saved.getParentEmail(),
                Boolean.TRUE.equals(saved.getParentCanView()),
                Boolean.TRUE.equals(saved.getPickupRequired()),
                saved.getPickupAddress(),
                saved.getPickupArea(),
                saved.getPickupLat(),
                saved.getPickupLng(),
                Boolean.TRUE.equals(saved.getWantsWomanInstructor()),
                Instant.now()
        ));

        return learnerMapper.toDetailResponse(saved, signedUrlOrNull(saved.getPhotoPath()));
    }

    @Transactional(readOnly = true)
    public LearnerHistoryResponse getHistory(UUID id) {
        Learner learner = findById(id);
        LearnerDetailResponse detail = learnerMapper.toDetailResponse(learner, signedUrlOrNull(learner.getPhotoPath()));
        List<EnrolmentResponse> enrolments = enrolmentRepository.findByLearnerIdOrderByCreatedAtDesc(id).stream()
                .map(e -> enrolmentMapper.toResponse(e, signedUrlOrNull(e.getFormPdfPath())))
                .toList();
        List<LicenceCaseResponse> licenceCases = licenceCaseRepository.findByLearnerId(id).stream()
                .map(licenceCaseMapper::toResponse)
                .toList();
        List<LicenceStageLogResponse> stageLogs = stageLogRepository.findByLearnerIdOrderByCreatedAtDesc(id).stream()
                .map(licenceCaseMapper::toStageLogResponse)
                .toList();
        List<RtoTestResponse> rtoTests = rtoTestRepository.findByLearnerIdOrderBySlotAtDesc(id).stream()
                .map(rtoTestMapper::toResponse)
                .toList();
        List<ReviewResponse> reviews = reviewRepository.findByLearnerIdOrderByRequestedAtDesc(id).stream()
                .map(reviewMapper::toResponse)
                .toList();
        return new LearnerHistoryResponse(detail, enrolments, licenceCases, stageLogs, rtoTests, reviews,
                enquiryRepository.findByLearnerIdAndStatusOrderByConvertedAtDesc(id, EnquiryStatus.CONVERTED));
    }

    @Transactional
    public MyLearnerResponse getMyLearner() {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null || user.email().isBlank()) {
            throw new ForbiddenException("LEARNER_NOT_LINKED", "No email claim present in token.");
        }
        Learner learner = learnerRepository.findByEmailIgnoreCase(user.email())
                .orElseThrow(() -> new ForbiddenException("LEARNER_NOT_FOUND", "No learner record matches your login email."));
        if (learner.getAuthUserId() == null && user.authUserId() != null) {
            learner.setAuthUserId(user.authUserId());
            learner = learnerRepository.save(learner);
        }
        List<EnrolmentResponse> enrolments = enrolmentRepository.findByLearnerIdOrderByCreatedAtDesc(learner.getId()).stream()
                .map(e -> enrolmentMapper.toResponse(e, signedUrlOrNull(e.getFormPdfPath())))
                .toList();
        List<LicenceCaseResponse> cases = licenceCaseRepository.findByLearnerId(learner.getId()).stream()
                .map(licenceCaseMapper::toResponse)
                .toList();
        List<MyRtoTestResponse> tests = rtoTestRepository.findByLearnerIdOrderBySlotAtDesc(learner.getId()).stream()
                .map(rtoTestMapper::toMyResponse)
                .toList();
        List<ReviewResponse> reviews = reviewRepository.findByLearnerIdOrderByRequestedAtDesc(learner.getId()).stream()
                .map(reviewMapper::toResponse)
                .toList();
        return learnerMapper.toMyLearnerResponse(learner, enrolments, cases, tests, reviews);
    }

    /**
     * L27: includes upcoming test date and mock readiness without exposing ID docs or internal notes.
     */
    @Transactional(readOnly = true)
    public List<ChildSummaryResponse> getMyChildren() {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null || user.email().isBlank()) {
            throw new ForbiddenException("PARENT_NOT_LINKED", "No email claim present in token.");
        }
        List<Learner> matched = learnerRepository.findByParentEmailIgnoreCaseOrderByFullNameAsc(user.email());
        if (matched.isEmpty()) {
            throw new ForbiddenException("PARENT_NOT_LINKED", "No learner is linked to your parent email.");
        }
        List<Learner> viewable = matched.stream()
                .filter(l -> Boolean.TRUE.equals(l.getParentCanView()))
                .toList();
        if (viewable.isEmpty()) {
            throw new ForbiddenException("PARENT_VIEW_DISABLED", "School has not enabled parent view for this learner.");
        }

        List<UUID> learnerIds = viewable.stream().map(Learner::getId).toList();
        Map<UUID, RtoTest> nextTestByLearner = new HashMap<>();
        for (RtoTest t : rtoTestRepository.findByLearnerIdInAndStatusOrderBySlotAtAsc(learnerIds, RtoTestStatus.BOOKED)) {
            nextTestByLearner.putIfAbsent(t.getLearnerId(), t);
        }

        Map<UUID, LicenceCase> caseByLearner = new HashMap<>();
        for (UUID lid : learnerIds) {
            List<LicenceCase> cases = licenceCaseRepository.findByLearnerId(lid);
            cases.stream()
                    .max(Comparator.comparing(LicenceCase::getUpdatedAt, Comparator.nullsFirst(Comparator.naturalOrder())))
                    .ifPresent(lc -> caseByLearner.put(lid, lc));
        }

        return viewable.stream().map(l -> {
            RtoTest nextTest = nextTestByLearner.get(l.getId());
            LicenceCase lc = caseByLearner.get(l.getId());
            return learnerMapper.toChildSummaryResponse(
                    l,
                    nextTest != null ? nextTest.getSlotAt() : null,
                    nextTest != null ? nextTest.getTestType().name() : null,
                    lc != null ? lc.getMockReady() : null,
                    lc != null ? lc.getMockLastScore() : null
            );
        }).toList();
    }

    /**
     * Ownership check helper: allows STAFF/OWNER or the matching LEARNER only.
     */
    @Transactional(readOnly = true)
    public Learner requireStaffOrOwningLearner(UUID learnerId) {
        CurrentUser user = currentUserProvider.require();
        Learner learner = findById(learnerId);
        if (user.isStaffOrOwner()) {
            return learner;
        }
        if (user.isLearner() && user.email() != null && learner.getEmail() != null
                && learner.getEmail().equalsIgnoreCase(user.email())) {
            return learner;
        }
        throw new ForbiddenException("FORBIDDEN", "You do not have permission to access this learner's resources.");
    }

    private Learner findById(UUID id) {
        return learnerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
    }

    private String signedUrlOrNull(String path) {
        if (path == null || path.isBlank()) {
            return null;
        }
        return fileStorageService.createDownloadUrl(path).url();
    }

    private String normalizeEmail(String s) {
        return (s == null || s.isBlank()) ? null : s.trim().toLowerCase(Locale.ROOT);
    }

    private String trimOrNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
