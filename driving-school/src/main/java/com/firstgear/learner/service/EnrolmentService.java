package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.CancelEnrolmentRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.request.SignFormRequest;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentFormResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.entity.PricingType;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.mapper.EnrolmentMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerDocumentRepository;
import com.firstgear.learner.repository.LearnerNumberGenerator;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.shared.util.TokenHashUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class EnrolmentService {

    private final EnrolmentRepository enrolmentRepository;
    private final LearnerRepository learnerRepository;
    private final CourseRepository courseRepository;
    private final LearnerDocumentRepository documentRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final LearnerNumberGenerator numberGenerator;
    private final EnrolmentMapper enrolmentMapper;
    private final EnrolmentPdfService pdfService;
    private final FileStorageService fileStorageService;
    private final SettingService settingService;
    private final LearnerDocumentService documentService;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;
    private final long formLinkTtlHours;
    private final String formVersion;
    private final String frontendUrl;

    public EnrolmentService(EnrolmentRepository enrolmentRepository,
                            LearnerRepository learnerRepository,
                            CourseRepository courseRepository,
                            LearnerDocumentRepository documentRepository,
                            LicenceCaseRepository licenceCaseRepository,
                            LicenceStageLogRepository stageLogRepository,
                            LearnerNumberGenerator numberGenerator,
                            EnrolmentMapper enrolmentMapper,
                            EnrolmentPdfService pdfService,
                            FileStorageService fileStorageService,
                            SettingService settingService,
                            LearnerDocumentService documentService,
                            NotificationService notificationService,
                            ApplicationEventPublisher eventPublisher,
                            CurrentUserProvider currentUserProvider,
                            @Value("${app.learner.form-link-ttl-hours:48}") long formLinkTtlHours,
                            @Value("${app.learner.form-version:2026.1}") String formVersion,
                            @Value("${app.frontend-url}") String frontendUrl) {
        this.enrolmentRepository = enrolmentRepository;
        this.learnerRepository = learnerRepository;
        this.courseRepository = courseRepository;
        this.documentRepository = documentRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.numberGenerator = numberGenerator;
        this.enrolmentMapper = enrolmentMapper;
        this.pdfService = pdfService;
        this.fileStorageService = fileStorageService;
        this.settingService = settingService;
        this.documentService = documentService;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.currentUserProvider = currentUserProvider;
        this.formLinkTtlHours = formLinkTtlHours;
        this.formVersion = formVersion;
        this.frontendUrl = frontendUrl;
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

        // The link must be in the message body: this message is the only thing the learner receives.
        // The outbox is the one place it is stored, and it is never written to the logs.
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
     * Signs the enrolment form using the one-time token, saves signature image + PDF copy,
     * marks token as used, activates the enrolment, and publishes EnrolmentActivated.
     */
    @Transactional
    public EnrolmentResponse signForm(String rawToken, SignFormRequest req, String clientIp) {
        Enrolment e = findValidTokenEnrolment(rawToken);

        String base64 = req.signatureImageBase64().trim();
        String mimeType = "image/png";
        String extFileName = "signature.png";
        if (base64.startsWith("data:")) {
            int comma = base64.indexOf(',');
            if (comma < 0) {
                throw new BadRequestException("INVALID_SIGNATURE", "Invalid signature data URL.");
            }
            String header = base64.substring(5, comma);
            if (header.contains("image/jpeg")) {
                mimeType = "image/jpeg";
                extFileName = "signature.jpg";
            }
            base64 = base64.substring(comma + 1);
        }
        byte[] signatureBytes;
        try {
            signatureBytes = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("INVALID_SIGNATURE", "Signature image must be valid base64.");
        }
        fileStorageService.validateFileMetadata(mimeType, signatureBytes.length);

        Instant now = Instant.now();
        String signaturePath = fileStorageService.saveInternalBytes("signatures", extFileName, mimeType, signatureBytes);

        e.setSignaturePath(signaturePath);
        e.setSignedByName(req.signedByName().trim());
        e.setSignedAt(now);
        e.setSignedIp(clientIp);
        e.setFormTokenUsedAt(now);

        String schoolAddress = settingService.getString("school_address", "");
        byte[] pdfBytes = pdfService.generateSignedFormPdf(e, schoolName(), schoolAddress, signatureBytes);
        String pdfPath = fileStorageService.saveInternalBytes(
                "enrolment-pdfs", e.getEnrolmentNo() + ".pdf", "application/pdf", pdfBytes);
        e.setFormPdfPath(pdfPath);

        return activateSignedEnrolment(e, now);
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
        return activateSignedEnrolment(e, Instant.now());
    }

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
        e.setStatus(EnrolmentStatus.CANCELLED);
        e.setCancelledAt(now);
        e.setCancelReason(req.cancelReason().trim());
        Enrolment saved = enrolmentRepository.save(e);

        // An enrolment that was never activated has no bill or lessons, so there is nothing to settle or cancel.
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

    private EnrolmentResponse activateSignedEnrolment(Enrolment e, Instant now) {
        e.setStatus(EnrolmentStatus.ACTIVE);
        e.setActivatedAt(now);
        Enrolment saved = enrolmentRepository.save(e);

        Learner learner = learnerRepository.findById(saved.getLearnerId())
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        Course course = courseRepository.findByCode(saved.getCourseCode())
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Course not found."));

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
                false,
                null,
                null,
                null,
                licenceCase.map(LicenceCase::getLlNumber).orElse(null),
                licenceCase.map(LicenceCase::getLlIssuedOn).orElse(null),
                licenceCase.map(LicenceCase::getLlExpiresOn).orElse(null),
                now
        ));

        return enrolmentMapper.toResponse(saved, signedUrlOrNull(saved.getFormPdfPath()));
    }

    /**
     * A learner taking a second course keeps the same licence case. Point it at the new enrolment so that licence help
     * and the test-day car come from the course the learner is on now, unless the licence is already finished.
     */
    private void linkLicenceCase(LicenceCase lc, Enrolment enrolment, Course course) {
        if (course.getPricingType() == PricingType.PER_LESSON
                || enrolment.getId().equals(lc.getEnrolmentId())
                || lc.getStage() == LicenceStage.PASSED
                || lc.getStage() == LicenceStage.DL_ISSUED
                || lc.getStage() == LicenceStage.CLOSED) {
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
            return; // Reuse existing case & documents for same learner + vehicle type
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
