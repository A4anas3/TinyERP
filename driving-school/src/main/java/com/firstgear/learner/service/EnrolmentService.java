package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.CancelEnrolmentRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.request.SignFormRequest;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentFormResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.dto.response.SignedFormConfirmationResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.entity.PricingType;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.mapper.EnrolmentMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerDocumentRepository;
import com.firstgear.learner.repository.LearnerNumberGenerator;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.shared.util.TokenHashUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Base64;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class EnrolmentService {

    private static final Logger log = LoggerFactory.getLogger(EnrolmentService.class);

    public static final Set<EnrolmentStatus> OPEN_STATUSES = EnumSet.of(
            EnrolmentStatus.DRAFT,
            EnrolmentStatus.AWAITING_SIGNATURE,
            EnrolmentStatus.ACTIVE
    );

    private static final Set<LicenceStage> FINISHED_LICENCE_STAGES = EnumSet.of(
            LicenceStage.PASSED,
            LicenceStage.DL_ISSUED,
            LicenceStage.CLOSED
    );
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "updatedAt", "enrolmentNo", "learnerName", "courseCode", "status", "activatedAt", "agreedPrice"
    );

    private final EnrolmentRepository enrolmentRepository;
    private final LearnerRepository learnerRepository;
    private final CourseRepository courseRepository;
    private final LearnerDocumentRepository documentRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final RtoTestRepository rtoTestRepository;
    private final LearnerNumberGenerator numberGenerator;
    private final EnrolmentMapper enrolmentMapper;
    private final EnrolmentPdfService pdfService;
    private final FileStorageService fileStorageService;
    private final SettingService settingService;
    private final LearnerDocumentService documentService;
    private final NotificationService notificationService;
    private final TrainingApi trainingApi;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;
    private final long formLinkTtlHours;
    private final String formVersion;
    private final String frontendUrl;
    private final Path storageRootDir;

    public EnrolmentService(EnrolmentRepository enrolmentRepository,
                            LearnerRepository learnerRepository,
                            CourseRepository courseRepository,
                            LearnerDocumentRepository documentRepository,
                            LicenceCaseRepository licenceCaseRepository,
                            LicenceStageLogRepository stageLogRepository,
                            RtoTestRepository rtoTestRepository,
                            LearnerNumberGenerator numberGenerator,
                            EnrolmentMapper enrolmentMapper,
                            EnrolmentPdfService pdfService,
                            FileStorageService fileStorageService,
                            SettingService settingService,
                            LearnerDocumentService documentService,
                            NotificationService notificationService,
                            TrainingApi trainingApi,
                            ApplicationEventPublisher eventPublisher,
                            CurrentUserProvider currentUserProvider,
                            @Value("${app.learner.form-link-ttl-hours:48}") long formLinkTtlHours,
                            @Value("${app.learner.form-version:2026.1}") String formVersion,
                            @Value("${app.frontend-url}") String frontendUrl,
                            @Value("${app.storage.root-dir:./data/private-storage}") String storageRootDir) {
        this.enrolmentRepository = enrolmentRepository;
        this.learnerRepository = learnerRepository;
        this.courseRepository = courseRepository;
        this.documentRepository = documentRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.rtoTestRepository = rtoTestRepository;
        this.numberGenerator = numberGenerator;
        this.enrolmentMapper = enrolmentMapper;
        this.pdfService = pdfService;
        this.fileStorageService = fileStorageService;
        this.settingService = settingService;
        this.documentService = documentService;
        this.notificationService = notificationService;
        this.trainingApi = trainingApi;
        this.eventPublisher = eventPublisher;
        this.currentUserProvider = currentUserProvider;
        this.formLinkTtlHours = formLinkTtlHours;
        this.formVersion = formVersion;
        this.frontendUrl = frontendUrl;
        this.storageRootDir = Paths.get(storageRootDir).toAbsolutePath().normalize();
    }

    @Transactional(readOnly = true)
    public PageResponse<EnrolmentResponse> list(EnrolmentStatus status,
                                                UUID learnerId,
                                                String courseCode,
                                                String q,
                                                Pageable pageable) {
        SortValidator.validate(pageable, ALLOWED_SORT_FIELDS);
        String normalizedCourse = (courseCode == null || courseCode.isBlank())
                ? null : courseCode.trim().toUpperCase(Locale.ROOT);
        String search = LikePatternUtil.escapeLike(q);
        Page<Enrolment> page = enrolmentRepository.search(
                status, learnerId != null, learnerId, normalizedCourse, search, pageable);
        return PageResponse.from(page.map(e -> enrolmentMapper.toResponse(e, signedUrlOrNull(e.getFormPdfPath()))));
    }

    @Transactional(readOnly = true)
    public EnrolmentResponse getDetail(UUID id) {
        Enrolment e = findById(id);
        return enrolmentMapper.toResponse(e, signedUrlOrNull(e.getFormPdfPath()));
    }

    @Transactional
    public EnrolmentResponse create(CreateEnrolmentRequest req) {
        if (req.vehicleType() == VehicleType.ANY) {
            throw new BadRequestException("INVALID_VEHICLE_TYPE", "Enrolment vehicleType must be CAR or SCOOTER.");
        }
        Learner learner = learnerRepository.findById(req.learnerId())
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        String courseCode = req.courseCode().trim().toUpperCase(Locale.ROOT);
        Course course = courseRepository.findByCode(courseCode)
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Course not found: " + courseCode));
        if (!Boolean.TRUE.equals(course.getActive())) {
            throw new BadRequestException("COURSE_INACTIVE", "This course is no longer active.");
        }
        if (course.getVehicleType() != VehicleType.ANY && course.getVehicleType() != req.vehicleType()) {
            throw new BadRequestException("VEHICLE_TYPE_MISMATCH",
                    "Course " + course.getCode() + " is for " + course.getVehicleType() + " only.");
        }

        // Age check on enrolment date (one day short of min_age refused; birthday accepted)
        LocalDate today = BusinessTime.today();
        int age = Period.between(learner.getDateOfBirth(), today).getYears();
        if (age < course.getMinAge()) {
            throw new BadRequestException("MIN_AGE_NOT_MET",
                    "Learner must be at least " + course.getMinAge() + " years old on enrolment date.");
        }

        boolean isRefresher = course.getPricingType() == PricingType.PER_LESSON
                || "REFRESHER".equalsIgnoreCase(course.getCode());

        // L28: disallow a second open enrolment for the same learner and non-Refresher course.
        if (!isRefresher && enrolmentRepository.existsByLearnerIdAndCourseCodeAndStatusIn(
                learner.getId(), course.getCode(), OPEN_STATUSES)) {
            throw new ConflictException("DUPLICATE_OPEN_ENROLMENT",
                    "Learner already has an open enrolment for course " + course.getCode() + ".");
        }

        int lessonsCount;
        BigDecimal listPrice;

        if (isRefresher) {
            boolean hasDl = documentRepository.existsByLearnerIdAndDocTypeAndStatusIn(
                    learner.getId(),
                    DocumentType.DRIVING_LICENCE,
                    List.of(DocumentStatus.UPLOADED, DocumentStatus.VERIFIED));
            if (!hasDl) {
                throw new BadRequestException("DRIVING_LICENCE_REQUIRED",
                        "Refresher course requires a driving licence document on file.");
            }
            if (req.lessonsCount() == null || req.lessonsCount() <= 0) {
                throw new BadRequestException("LESSONS_COUNT_REQUIRED",
                        "Refresher course requires a positive lessonsCount.");
            }
            lessonsCount = req.lessonsCount();
            listPrice = course.getPrice().multiply(BigDecimal.valueOf(lessonsCount));
        } else {
            lessonsCount = course.getDrivingLessons();
            listPrice = course.getPrice();
        }

        BigDecimal discount = req.discountAmount() == null ? BigDecimal.ZERO : req.discountAmount();
        if (discount.compareTo(listPrice) > 0) {
            throw new BadRequestException("INVALID_DISCOUNT", "Discount cannot exceed list price.");
        }
        BigDecimal agreedPrice = listPrice.subtract(discount);
        BigDecimal defaultExtra = settingService.getBigDecimal("extra_lesson_price", BigDecimal.valueOf(450));
        BigDecimal extraPrice = course.getExtraLessonPrice() != null ? course.getExtraLessonPrice() : defaultExtra;

        Enrolment enrolment = Enrolment.builder()
                .enrolmentNo(numberGenerator.nextEnrolmentNo())
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .courseCode(course.getCode())
                .courseName(course.getName())
                .vehicleType(req.vehicleType())
                .lessonsCount(lessonsCount)
                .lessonMinutes(course.getLessonMinutes())
                .simulatorSessions(course.getSimulatorSessions())
                .includesLicenceHelp(Boolean.TRUE.equals(course.getIncludesLicenceHelp()))
                .includesTestCar(Boolean.TRUE.equals(course.getIncludesTestCar()))
                .licenceServiceAmount(course.getLicenceServiceAmount())
                .extraLessonPrice(extraPrice)
                .listPrice(listPrice)
                .discountAmount(discount)
                .agreedPrice(agreedPrice)
                .formVersion(formVersion)
                .status(EnrolmentStatus.DRAFT)
                .build();

        Enrolment saved = enrolmentRepository.save(enrolment);

        // Create a licence case for every learner except Refresher (if not already present for learner + vehicleType)
        if (!isRefresher) {
            ensureLicenceCase(learner, saved, course);
        }

        return enrolmentMapper.toResponse(saved, null);
    }

    @Transactional
    public EnrolmentFormLinkResponse sendForm(UUID enrolmentId) {
        Enrolment e = findById(enrolmentId);
        if (e.getSignedAt() != null) {
            throw new BadRequestException("ALREADY_SIGNED", "This enrolment form has already been signed.");
        }
        if (e.getStatus() == EnrolmentStatus.CANCELLED || e.getStatus() == EnrolmentStatus.COMPLETED) {
            throw new BadRequestException("ENROLMENT_CLOSED", "Cannot send form for a closed enrolment.");
        }
        String rawToken = TokenHashUtil.generateToken();
        Instant expiresAt = Instant.now().plus(formLinkTtlHours, ChronoUnit.HOURS);

        e.setFormTokenHash(TokenHashUtil.sha256Hex(rawToken));
        e.setFormTokenExpiresAt(expiresAt);
        e.setFormTokenUsedAt(null);
        e.setStatus(EnrolmentStatus.AWAITING_SIGNATURE);
        enrolmentRepository.save(e);

        String formPath = "/enrolment-forms/" + rawToken;

        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.SMS,
                "LEARNER",
                e.getLearnerName(),
                e.getLearnerPhone(),
                null,
                "ENROLMENT_FORM_SENT",
                "Please sign your FirstGear enrolment form",
                "Your enrolment form " + e.getEnrolmentNo() + " is ready. Sign it here within "
                        + formLinkTtlHours + " hours: " + frontendUrl + formPath,
                NotificationPriority.NORMAL,
                "ENROLMENT",
                e.getId(),
                "ENROLMENT_FORM:" + e.getId() + ":" + expiresAt.getEpochSecond(),
                Instant.now()
        ));

        return new EnrolmentFormLinkResponse(e.getId(), formPath, expiresAt);
    }

    @Transactional(readOnly = true)
    public EnrolmentFormResponse getFormByToken(String rawToken) {
        Enrolment e = findValidTokenEnrolment(rawToken);
        return enrolmentMapper.toFormResponse(e, schoolName());
    }

    /**
     * Signs the enrolment form using the one-time token, validates signature magic bytes (L37),
     * deletes written files on DB rollback (L40), activates the enrolment, and returns a minimal
     * public confirmation with no internal ids, phone, prices, or PDF link (L30).
     */
    @Transactional
    public SignedFormConfirmationResponse signForm(String rawToken, SignFormRequest req, String clientIp) {
        Enrolment e = findValidTokenEnrolment(rawToken);

        String base64 = req.signatureImageBase64().trim();
        String declaredMime = "image/png";
        String extFileName = "signature.png";
        if (base64.startsWith("data:")) {
            int comma = base64.indexOf(',');
            if (comma < 0) {
                throw new BadRequestException("INVALID_SIGNATURE", "Invalid signature data URL.");
            }
            String header = base64.substring(5, comma).toLowerCase(Locale.ROOT);
            if (header.contains("image/jpeg")) {
                declaredMime = "image/jpeg";
                extFileName = "signature.jpg";
            } else if (!header.contains("image/png")) {
                throw new BadRequestException("INVALID_SIGNATURE", "Signature image must be PNG or JPEG.");
            }
            base64 = base64.substring(comma + 1);
        }
        byte[] signatureBytes;
        try {
            signatureBytes = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("INVALID_SIGNATURE", "Signature image must be valid base64.");
        }
        fileStorageService.validateFileMetadata(declaredMime, signatureBytes.length);

        // L37: verify real PNG or JPEG magic bytes.
        if (!isValidImageMagicBytes(declaredMime, signatureBytes)) {
            throw new BadRequestException("INVALID_SIGNATURE", "Signature bytes are not a valid PNG or JPEG image.");
        }

        Instant now = Instant.now();
        String signaturePath = fileStorageService.saveInternalBytes("signatures", extFileName, declaredMime, signatureBytes);
        registerRollbackFileCleanup(signaturePath);

        e.setSignaturePath(signaturePath);
        e.setSignedByName(req.signedByName().trim());
        e.setSignedAt(now);
        e.setSignedIp(clientIp);
        e.setFormTokenUsedAt(now);

        String schoolAddress = settingService.getString("school_address", "");
        byte[] pdfBytes = pdfService.generateSignedFormPdf(e, schoolName(), schoolAddress, signatureBytes);
        String pdfPath = fileStorageService.saveInternalBytes(
                "enrolment-pdfs", e.getEnrolmentNo() + ".pdf", "application/pdf", pdfBytes);
        registerRollbackFileCleanup(pdfPath);
        e.setFormPdfPath(pdfPath);

        activateSignedEnrolment(e, now);
        return new SignedFormConfirmationResponse(e.getEnrolmentNo(), e.getLearnerName(), e.getCourseName(), now);
    }

    /**
     * Explicit guard: an enrolment without a signature can NEVER be activated.
     */
    @Transactional
    public EnrolmentResponse activate(UUID enrolmentId) {
        Enrolment e = findById(enrolmentId);
        if (e.getSignedAt() == null || e.getSignaturePath() == null) {
            throw new BadRequestException("SIGNATURE_REQUIRED", "Enrolment cannot be activated without a signature.");
        }
        if (e.getStatus() == EnrolmentStatus.ACTIVE) {
            return enrolmentMapper.toResponse(e, signedUrlOrNull(e.getFormPdfPath()));
        }
        if (e.getStatus() == EnrolmentStatus.CANCELLED || e.getStatus() == EnrolmentStatus.COMPLETED) {
            throw new BadRequestException("ENROLMENT_CLOSED", "Closed enrolment cannot be activated.");
        }
        if (!"REFRESHER".equalsIgnoreCase(e.getCourseCode())
                && enrolmentRepository.existsByLearnerIdAndCourseCodeAndStatusInAndIdNot(
                        e.getLearnerId(), e.getCourseCode(), OPEN_STATUSES, e.getId())) {
            throw new ConflictException("DUPLICATE_OPEN_ENROLMENT",
                    "Learner already has another open enrolment for course " + e.getCourseCode() + ".");
        }
        return activateSignedEnrolment(e, Instant.now());
    }

    /**
     * Cancels an enrolment and cleans up the learner's current course, open licence case,
     * booked RTO tests, and learner status (L25).
     */
    @Transactional
    public EnrolmentResponse cancel(UUID enrolmentId, CancelEnrolmentRequest req) {
        Enrolment e = findById(enrolmentId);
        if (e.getStatus() == EnrolmentStatus.CANCELLED) {
            throw new BadRequestException("ALREADY_CANCELLED", "Enrolment is already cancelled.");
        }
        if (e.getStatus() == EnrolmentStatus.COMPLETED) {
            throw new BadRequestException("ALREADY_COMPLETED", "Completed enrolment cannot be cancelled.");
        }
        boolean wasActive = e.getStatus() == EnrolmentStatus.ACTIVE;
        Instant now = Instant.now();
        String reason = req.cancelReason().trim();
        e.setStatus(EnrolmentStatus.CANCELLED);
        e.setCancelledAt(now);
        e.setCancelReason(reason);
        Enrolment saved = enrolmentRepository.save(e);

        // Close any open licence case linked to this enrolment and cancel booked RTO tests.
        List<LicenceCase> linkedCases = licenceCaseRepository.findByEnrolmentId(saved.getId());
        for (LicenceCase lc : linkedCases) {
            if (!FINISHED_LICENCE_STAGES.contains(lc.getStage())) {
                List<RtoTest> bookedTests = rtoTestRepository.findByLicenceCaseIdAndStatus(lc.getId(), RtoTestStatus.BOOKED);
                for (RtoTest t : bookedTests) {
                    t.setStatus(RtoTestStatus.CANCELLED);
                    t.setResultNote("Cancelled because enrolment " + saved.getEnrolmentNo() + " was cancelled");
                    t.setResultByEmail(currentUserProvider.currentEmailOrNull());
                    t.setResultAt(now);
                    rtoTestRepository.save(t);
                    if (t.getTestLessonId() != null) {
                        trainingApi.releaseTestCar(t.getTestLessonId(), "Enrolment cancelled: " + saved.getEnrolmentNo());
                    }
                }
                LicenceStage from = lc.getStage();
                lc.setStage(LicenceStage.CLOSED);
                lc.setTestVehicleId(null);
                lc.setTestVehicleCode(null);
                lc.setDlTestAt(null);
                lc.setLlTestAt(null);
                licenceCaseRepository.save(lc);
                stageLogRepository.save(LicenceStageLog.builder()
                        .licenceCaseId(lc.getId())
                        .learnerId(lc.getLearnerId())
                        .fromStage(from.name())
                        .toStage(LicenceStage.CLOSED.name())
                        .note("Closed on enrolment cancellation: " + reason)
                        .changedByEmail(currentUserProvider.currentEmailOrNull())
                        .build());
                eventPublisher.publishEvent(new LearnerLicenceChanged(
                        lc.getLearnerId(),
                        lc.getId(),
                        lc.getVehicleType().name(),
                        lc.getStage().name(),
                        lc.getLlNumber(),
                        lc.getLlIssuedOn(),
                        lc.getDlEligibleOn(),
                        lc.getLlExpiresOn(),
                        lc.getDlNumber(),
                        lc.getDlIssuedOn(),
                        now
                ));
            }
        }

        // Clear current course/counters on learner; switch to another active enrolment if one exists,
        // otherwise mark DROPPED when no other open enrolment remains.
        learnerRepository.findById(saved.getLearnerId()).ifPresent(learner -> {
            if (saved.getId().equals(learner.getCurrentEnrolmentId())) {
                List<Enrolment> otherActive = enrolmentRepository
                        .findByLearnerIdAndStatusOrderByActivatedAtDesc(learner.getId(), EnrolmentStatus.ACTIVE);
                if (!otherActive.isEmpty()) {
                    Enrolment next = otherActive.get(0);
                    learner.setCurrentEnrolmentId(next.getId());
                    learner.setCurrentCourseCode(next.getCourseCode());
                    learner.setCurrentCourseName(next.getCourseName());
                } else {
                    learner.setCurrentEnrolmentId(null);
                    learner.setCurrentCourseCode(null);
                    learner.setCurrentCourseName(null);
                    learner.setLessonsTotal(0);
                    learner.setLessonsUsed(0);
                    learner.setLessonsRemaining(0);
                }
            }
            if (!linkedCases.isEmpty()) {
                licenceCaseRepository.findByLearnerId(learner.getId()).stream()
                        .filter(c -> c.getId().equals(linkedCases.get(0).getId()))
                        .findFirst()
                        .ifPresent(c -> learner.setLicenceStage(c.getStage().name()));
            }
            boolean hasAnyOpen = enrolmentRepository.existsByLearnerIdAndStatusIn(learner.getId(), OPEN_STATUSES);
            if (!hasAnyOpen && learner.getStatus() == LearnerStatus.ACTIVE) {
                learner.setStatus(LearnerStatus.DROPPED);
            }
            learnerRepository.save(learner);
        });

        // An enrolment that was never activated has no bill or lessons, so there is nothing to settle in finance.
        if (wasActive) {
            eventPublisher.publishEvent(new EnrolmentCancelled(
                    saved.getId(),
                    saved.getEnrolmentNo(),
                    saved.getLearnerId(),
                    saved.getLearnerName(),
                    saved.getCourseCode(),
                    saved.getCancelReason(),
                    now
            ));
        }

        return enrolmentMapper.toResponse(saved, signedUrlOrNull(saved.getFormPdfPath()));
    }

    /**
     * L24: marks an enrolment COMPLETED when no lessons remain and the licence case is finished
     * (or no licence case is needed), then marks the learner COMPLETED if no open enrolment remains.
     */
    @Transactional
    public void tryCompleteEnrolment(UUID enrolmentId) {
        if (enrolmentId == null) {
            return;
        }
        enrolmentRepository.findById(enrolmentId).ifPresent(e -> {
            if (e.getStatus() != EnrolmentStatus.ACTIVE) {
                return;
            }
            Learner learner = learnerRepository.findById(e.getLearnerId()).orElse(null);
            if (learner == null) {
                return;
            }
            boolean isCurrent = e.getId().equals(learner.getCurrentEnrolmentId());
            if (!isCurrent || learner.getLessonsRemaining() == null || learner.getLessonsRemaining() > 0) {
                return;
            }
            boolean isRefresher = "REFRESHER".equalsIgnoreCase(e.getCourseCode());
            boolean licenceFinished = isRefresher || licenceCaseRepository
                    .findByLearnerIdAndVehicleType(learner.getId(), e.getVehicleType())
                    .map(lc -> FINISHED_LICENCE_STAGES.contains(lc.getStage()))
                    .orElse(true);
            if (!licenceFinished) {
                return;
            }
            e.setStatus(EnrolmentStatus.COMPLETED);
            enrolmentRepository.save(e);

            boolean hasOpen = enrolmentRepository.existsByLearnerIdAndStatusIn(learner.getId(), OPEN_STATUSES);
            if (!hasOpen && learner.getStatus() == LearnerStatus.ACTIVE) {
                learner.setStatus(LearnerStatus.COMPLETED);
                learnerRepository.save(learner);
            }
        });
    }

    private EnrolmentResponse activateSignedEnrolment(Enrolment e, Instant now) {
        e.setStatus(EnrolmentStatus.ACTIVE);
        e.setActivatedAt(now);
        Enrolment saved = enrolmentRepository.save(e);

        Learner learner = learnerRepository.findById(saved.getLearnerId())
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        Course course = courseRepository.findByCode(saved.getCourseCode())
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Course not found."));

        learner.setStatus(LearnerStatus.ACTIVE);
        learner.setCurrentEnrolmentId(saved.getId());
        learner.setCurrentCourseCode(saved.getCourseCode());
        learner.setCurrentCourseName(saved.getCourseName());
        learner.setLessonsTotal(saved.getLessonsCount());
        learner.setLessonsUsed(0);
        learner.setLessonsRemaining(saved.getLessonsCount());
        learnerRepository.save(learner);

        Optional<LicenceCase> licenceCase = licenceCaseRepository.findByLearnerIdAndVehicleType(
                learner.getId(), saved.getVehicleType());
        licenceCase.ifPresent(lc -> linkLicenceCase(lc, saved, course));

        List<String> preferredDays = learner.getPreferredDays() == null
                ? null : Arrays.asList(learner.getPreferredDays());

        eventPublisher.publishEvent(new EnrolmentActivated(
                saved.getId(),
                saved.getEnrolmentNo(),
                learner.getId(),
                learner.getLearnerNo(),
                learner.getFullName(),
                learner.getPhone(),
                learner.getEmail(),
                learner.getAddress(),
                learner.getParentEmail(),
                Boolean.TRUE.equals(learner.getParentCanView()),
                saved.getCourseCode(),
                saved.getCourseName(),
                saved.getVehicleType().name(),
                saved.getLessonsCount(),
                saved.getLessonMinutes(),
                saved.getSimulatorSessions(),
                Boolean.TRUE.equals(course.getIncludesPickup()),
                Boolean.TRUE.equals(course.getIncludesTheory()),
                Boolean.TRUE.equals(course.getIncludesRoadSigns()),
                Boolean.TRUE.equals(saved.getIncludesLicenceHelp()),
                Boolean.TRUE.equals(saved.getIncludesTestCar()),
                saved.getLicenceServiceAmount(),
                saved.getExtraLessonPrice(),
                saved.getListPrice(),
                saved.getDiscountAmount(),
                saved.getAgreedPrice(),
                Boolean.TRUE.equals(learner.getPickupRequired()),
                learner.getPickupAddress(),
                learner.getPickupArea(),
                learner.getPickupLat(),
                learner.getPickupLng(),
                Boolean.TRUE.equals(learner.getWantsWomanInstructor()),
                Boolean.TRUE.equals(learner.getHasLearnerLicence()),
                preferredDays,
                learner.getPreferredTimeFrom(),
                learner.getPreferredTimeTo(),
                licenceCase.map(LicenceCase::getLlNumber).orElse(null),
                licenceCase.map(LicenceCase::getLlIssuedOn).orElse(null),
                licenceCase.map(LicenceCase::getLlExpiresOn).orElse(null),
                now
        ));

        return enrolmentMapper.toResponse(saved, signedUrlOrNull(saved.getFormPdfPath()));
    }

    private void linkLicenceCase(LicenceCase lc, Enrolment enrolment, Course course) {
        if (course.getPricingType() == PricingType.PER_LESSON
                || enrolment.getId().equals(lc.getEnrolmentId())
                || FINISHED_LICENCE_STAGES.contains(lc.getStage())) {
            return;
        }
        lc.setEnrolmentId(enrolment.getId());
        lc.setCourseName(enrolment.getCourseName());
        if (Boolean.TRUE.equals(enrolment.getIncludesLicenceHelp())) {
            lc.setHandledBy(LicenceHandledBy.SCHOOL);
        }
        licenceCaseRepository.save(lc);
    }

    private String schoolName() {
        String name = settingService.getString("school_name", "");
        return name.isBlank() ? "FirstGear Driving School" : name;
    }

    private void ensureLicenceCase(Learner learner, Enrolment enrolment, Course course) {
        Optional<LicenceCase> existing = licenceCaseRepository.findByLearnerIdAndVehicleType(
                learner.getId(), enrolment.getVehicleType());
        if (existing.isPresent()) {
            return;
        }
        LicenceStage initialStage = Boolean.TRUE.equals(learner.getDocumentsComplete())
                ? LicenceStage.DOCS_COLLECTED
                : LicenceStage.DOCS_PENDING;
        List<String> missingDocuments = documentService.missingRequiredDocuments(learner.getId());
        LicenceCase lc = LicenceCase.builder()
                .learnerId(learner.getId())
                .enrolmentId(enrolment.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .learnerEmail(learner.getEmail())
                .courseName(enrolment.getCourseName())
                .vehicleType(enrolment.getVehicleType())
                .handledBy(Boolean.TRUE.equals(course.getIncludesLicenceHelp())
                        ? LicenceHandledBy.SCHOOL : LicenceHandledBy.LEARNER)
                .stage(initialStage)
                .missingDocuments(missingDocuments.isEmpty() ? null : missingDocuments.toArray(String[]::new))
                .mockReady(false)
                .dlAttempts(0)
                .build();
        LicenceCase saved = licenceCaseRepository.save(lc);
        stageLogRepository.save(LicenceStageLog.builder()
                .licenceCaseId(saved.getId())
                .learnerId(learner.getId())
                .fromStage(null)
                .toStage(initialStage.name())
                .note("Licence case opened on enrolment " + enrolment.getEnrolmentNo())
                .changedByEmail(currentUserProvider.currentEmailOrNull())
                .build());
        learner.setLicenceStage(initialStage.name());
        learnerRepository.save(learner);
    }

    private Enrolment findValidTokenEnrolment(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ResourceNotFoundException("FORM_TOKEN_INVALID", "Enrolment form link is invalid.");
        }
        String hash = TokenHashUtil.sha256Hex(rawToken.trim());
        Enrolment e = enrolmentRepository.findByFormTokenHash(hash)
                .orElseThrow(() -> new ResourceNotFoundException("FORM_TOKEN_INVALID", "Enrolment form link is invalid."));
        if (e.getFormTokenUsedAt() != null || e.getSignedAt() != null) {
            throw new ConflictException("FORM_ALREADY_USED", "This enrolment form link has already been used.");
        }
        if (e.getFormTokenExpiresAt() == null || Instant.now().isAfter(e.getFormTokenExpiresAt())) {
            throw new ConflictException("FORM_TOKEN_EXPIRED", "This enrolment form link has expired.");
        }
        if (e.getStatus() == EnrolmentStatus.CANCELLED) {
            throw new ConflictException("ENROLMENT_CANCELLED", "This enrolment has been cancelled.");
        }
        return e;
    }

    private boolean isValidImageMagicBytes(String mimeType, byte[] bytes) {
        if ("image/png".equals(mimeType)) {
            return bytes.length >= 8
                    && (bytes[0] & 0xFF) == 0x89
                    && bytes[1] == 0x50
                    && bytes[2] == 0x4E
                    && bytes[3] == 0x47
                    && bytes[4] == 0x0D
                    && bytes[5] == 0x0A
                    && bytes[6] == 0x1A
                    && bytes[7] == 0x0A;
        }
        if ("image/jpeg".equals(mimeType)) {
            return bytes.length >= 3
                    && (bytes[0] & 0xFF) == 0xFF
                    && (bytes[1] & 0xFF) == 0xD8
                    && (bytes[2] & 0xFF) == 0xFF;
        }
        return false;
    }

    private void registerRollbackFileCleanup(String relativePath) {
        if (relativePath == null || !TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    try {
                        Path target = storageRootDir.resolve(relativePath).normalize();
                        if (target.startsWith(storageRootDir)) {
                            Files.deleteIfExists(target);
                        }
                    } catch (IOException ex) {
                        log.warn("Failed to clean up orphaned file {} on rollback: {}", relativePath, ex.getMessage());
                    }
                }
            }
        });
    }

    private Enrolment findById(UUID id) {
        return enrolmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ENROLMENT_NOT_FOUND", "Enrolment not found."));
    }

    private String signedUrlOrNull(String path) {
        if (path == null || path.isBlank()) {
            return null;
        }
        return fileStorageService.createDownloadUrl(path).url();
    }
}
