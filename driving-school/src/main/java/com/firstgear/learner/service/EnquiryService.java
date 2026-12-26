package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.AddFollowUpRequest;
import com.firstgear.learner.dto.request.BookTrialRequest;
import com.firstgear.learner.dto.request.CancelTrialRequest;
import com.firstgear.learner.dto.request.ConvertEnquiryRequest;
import com.firstgear.learner.dto.request.CreateEnquiryRequest;
import com.firstgear.learner.dto.request.MarkEnquiryLostRequest;
import com.firstgear.learner.dto.request.ReopenEnquiryRequest;
import com.firstgear.learner.dto.request.UpdateEnquiryRequest;
import com.firstgear.learner.dto.response.EnquiryDetailResponse;
import com.firstgear.learner.dto.response.EnquirySummaryResponse;
import com.firstgear.learner.dto.response.FollowUpResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.EnquiryFollowUp;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.mapper.EnquiryMapper;
import com.firstgear.learner.mapper.LearnerMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.learner.repository.EnquiryFollowUpRepository;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.LearnerNumberGenerator;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.EnquiryConverted;
import com.firstgear.shared.event.EnquiryCreated;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class EnquiryService {

    private static final Set<String> PARENT_RELATIONS = Set.of("father", "mother", "guardian");
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "updatedAt", "enquiryNo", "fullName", "status", "nextFollowUpAt", "trialAt"
    );

    private final EnquiryRepository enquiryRepository;
    private final EnquiryFollowUpRepository followUpRepository;
    private final CourseRepository courseRepository;
    private final LearnerRepository learnerRepository;
    private final LearnerNumberGenerator numberGenerator;
    private final EnquiryMapper enquiryMapper;
    private final LearnerMapper learnerMapper;
    private final TrainingApi trainingApi;
    private final ApplicationEventPublisher eventPublisher;
    private final CurrentUserProvider currentUserProvider;

    public EnquiryService(EnquiryRepository enquiryRepository,
                          EnquiryFollowUpRepository followUpRepository,
                          CourseRepository courseRepository,
                          LearnerRepository learnerRepository,
                          LearnerNumberGenerator numberGenerator,
                          EnquiryMapper enquiryMapper,
                          LearnerMapper learnerMapper,
                          TrainingApi trainingApi,
                          ApplicationEventPublisher eventPublisher,
                          CurrentUserProvider currentUserProvider) {
        this.enquiryRepository = enquiryRepository;
        this.followUpRepository = followUpRepository;
        this.courseRepository = courseRepository;
        this.learnerRepository = learnerRepository;
        this.numberGenerator = numberGenerator;
        this.enquiryMapper = enquiryMapper;
        this.learnerMapper = learnerMapper;
        this.trainingApi = trainingApi;
        this.eventPublisher = eventPublisher;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public EnquiryDetailResponse create(CreateEnquiryRequest req) {
        if (req.vehicleType() == VehicleType.ANY) {
            throw new BadRequestException("INVALID_VEHICLE_TYPE", "Enquiry vehicleType must be CAR or SCOOTER.");
        }
        String courseCode = normalizeUpper(req.courseCode());
        String courseName = resolveCourseName(courseCode);
        Instant nextFollowUp = req.nextFollowUpAt() != null
                ? req.nextFollowUpAt()
                : Instant.now().plus(1, ChronoUnit.DAYS);

        Enquiry enquiry = Enquiry.builder()
                .enquiryNo(numberGenerator.nextEnquiryNo())
                .fullName(req.fullName().trim())
                .phone(req.phone().trim())
                .email(normalizeEmail(req.email()))
                .dateOfBirth(req.dateOfBirth())
                .enquirerName(trimOrNull(req.enquirerName()))
                .enquirerRelation(trimOrNull(req.enquirerRelation()))
                .enquirerPhone(trimOrNull(req.enquirerPhone()))
                .source(req.source())
                .vehicleType(req.vehicleType())
                .courseCode(courseCode)
                .courseName(courseName)
                .hasLearnerLicence(req.hasLearnerLicence())
                .preferredDays(toArray(req.preferredDays()))
                .preferredTimeFrom(req.preferredTimeFrom())
                .preferredTimeTo(req.preferredTimeTo())
                .pickupRequired(req.pickupRequired())
                .pickupAddress(trimOrNull(req.pickupAddress()))
                .pickupArea(trimOrNull(req.pickupArea()))
                .pickupLat(req.pickupLat())
                .pickupLng(req.pickupLng())
                .wantsWomanInstructor(req.wantsWomanInstructor())
                .trialRequested(req.trialRequested())
                .status(EnquiryStatus.NEW)
                .nextFollowUpAt(nextFollowUp)
                .assignedToEmail(normalizeEmail(req.assignedToEmail()))
                .build();

        Enquiry saved = enquiryRepository.save(enquiry);
        eventPublisher.publishEvent(new EnquiryCreated(
                saved.getId(),
                saved.getEnquiryNo(),
                BusinessTime.toBusinessDate(saved.getCreatedAt()),
                saved.getSource().name(),
                saved.getVehicleType().name(),
                saved.getCourseCode(),
                saved.getCreatedAt()
        ));
        return enquiryMapper.toDetailResponse(saved, List.of());
    }

    @Transactional(readOnly = true)
    public PageResponse<EnquirySummaryResponse> list(EnquiryStatus status,
                                                     String q,
                                                     boolean followUpDue,
                                                     Pageable pageable) {
        SortValidator.validate(pageable, ALLOWED_SORT_FIELDS);
        String search = LikePatternUtil.escapeLike(q);
        Instant dueBefore = followUpDue
                ? BusinessTime.atStartOfDay(BusinessTime.today().plusDays(1)).toInstant().minusMillis(1)
                : Instant.EPOCH;
        Page<EnquirySummaryResponse> page = enquiryRepository.searchSummaries(
                status, search, followUpDue, dueBefore, pageable);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public EnquiryDetailResponse getDetail(UUID id) {
        Enquiry enquiry = findById(id);
        List<EnquiryFollowUp> followUps = followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id);
        return enquiryMapper.toDetailResponse(enquiry, followUps);
    }

    /**
     * Partial PATCH (L35): only non-null fields are modified.
     */
    @Transactional
    public EnquiryDetailResponse update(UUID id, UpdateEnquiryRequest req) {
        Enquiry enquiry = findById(id);
        if (!enquiry.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Enquiry was modified by someone else. Please refresh.");
        }
        if (enquiry.getStatus() == EnquiryStatus.CONVERTED) {
            throw new BadRequestException("ENQUIRY_CONVERTED", "Converted enquiries cannot be edited.");
        }
        if (req.vehicleType() == VehicleType.ANY) {
            throw new BadRequestException("INVALID_VEHICLE_TYPE", "Enquiry vehicleType must be CAR or SCOOTER.");
        }
        if (isOpen(enquiry.getStatus()) && req.nextFollowUpAt() == null && enquiry.getNextFollowUpAt() == null) {
            throw new BadRequestException("FOLLOW_UP_REQUIRED", "An open enquiry must have a nextFollowUpAt date.");
        }

        if (req.fullName() != null) {
            String trimmed = req.fullName().trim();
            if (trimmed.isEmpty()) {
                throw new BadRequestException("INVALID_NAME", "fullName cannot be blank.");
            }
            enquiry.setFullName(trimmed);
        }
        if (req.phone() != null) {
            enquiry.setPhone(req.phone().trim());
        }
        if (req.email() != null) {
            enquiry.setEmail(normalizeEmail(req.email()));
        }
        if (req.dateOfBirth() != null) {
            enquiry.setDateOfBirth(req.dateOfBirth());
        }
        if (req.enquirerName() != null) {
            enquiry.setEnquirerName(trimOrNull(req.enquirerName()));
        }
        if (req.enquirerRelation() != null) {
            enquiry.setEnquirerRelation(trimOrNull(req.enquirerRelation()));
        }
        if (req.enquirerPhone() != null) {
            enquiry.setEnquirerPhone(trimOrNull(req.enquirerPhone()));
        }
        if (req.source() != null) {
            enquiry.setSource(req.source());
        }
        if (req.vehicleType() != null) {
            enquiry.setVehicleType(req.vehicleType());
        }
        if (req.courseCode() != null) {
            String courseCode = normalizeUpper(req.courseCode());
            if (!Objects.equals(courseCode, enquiry.getCourseCode())) {
                enquiry.setCourseCode(courseCode);
                enquiry.setCourseName(resolveCourseName(courseCode));
            }
        }
        if (req.hasLearnerLicence() != null) {
            enquiry.setHasLearnerLicence(req.hasLearnerLicence());
        }
        if (req.preferredDays() != null) {
            enquiry.setPreferredDays(toArray(req.preferredDays()));
        }
        if (req.preferredTimeFrom() != null) {
            enquiry.setPreferredTimeFrom(req.preferredTimeFrom());
        }
        if (req.preferredTimeTo() != null) {
            enquiry.setPreferredTimeTo(req.preferredTimeTo());
        }
        if (req.pickupRequired() != null) {
            enquiry.setPickupRequired(req.pickupRequired());
        }
        if (req.pickupAddress() != null) {
            enquiry.setPickupAddress(trimOrNull(req.pickupAddress()));
        }
        if (req.pickupArea() != null) {
            enquiry.setPickupArea(trimOrNull(req.pickupArea()));
        }
        if (req.pickupLat() != null) {
            enquiry.setPickupLat(req.pickupLat());
        }
        if (req.pickupLng() != null) {
            enquiry.setPickupLng(req.pickupLng());
        }
        if (req.wantsWomanInstructor() != null) {
            enquiry.setWantsWomanInstructor(req.wantsWomanInstructor());
        }
        if (req.trialRequested() != null) {
            enquiry.setTrialRequested(req.trialRequested());
        }
        if (req.nextFollowUpAt() != null) {
            enquiry.setNextFollowUpAt(req.nextFollowUpAt());
        }
        if (req.assignedToEmail() != null) {
            enquiry.setAssignedToEmail(normalizeEmail(req.assignedToEmail()));
        }

        Enquiry saved = enquiryRepository.saveAndFlush(enquiry);
        List<EnquiryFollowUp> followUps = followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id);
        return enquiryMapper.toDetailResponse(saved, followUps);
    }

    @Transactional
    public FollowUpResponse addFollowUp(UUID id, AddFollowUpRequest req) {
        Enquiry enquiry = findById(id);
        if (isOpen(enquiry.getStatus()) && req.nextFollowUpAt() == null) {
            throw new BadRequestException("FOLLOW_UP_REQUIRED", "An open enquiry must always have a nextFollowUpAt.");
        }
        Instant now = Instant.now();
        String actorEmail = currentUserProvider.require().email();
        EnquiryFollowUp followUp = EnquiryFollowUp.builder()
                .enquiryId(enquiry.getId())
                .channel(req.channel())
                .note(req.note().trim())
                .doneByEmail(actorEmail == null ? "staff" : actorEmail)
                .doneAt(now)
                .nextFollowUpAt(req.nextFollowUpAt())
                .build();
        EnquiryFollowUp savedFollowUp = followUpRepository.save(followUp);

        enquiry.setLastNote(req.note().trim());
        if (req.nextFollowUpAt() != null && isOpen(enquiry.getStatus())) {
            enquiry.setNextFollowUpAt(req.nextFollowUpAt());
        }
        if (enquiry.getStatus() == EnquiryStatus.NEW) {
            enquiry.setStatus(EnquiryStatus.CONTACTED);
        }
        enquiryRepository.save(enquiry);
        return enquiryMapper.toFollowUpResponse(savedFollowUp);
    }

    @Transactional
    public EnquiryDetailResponse bookTrial(UUID id, BookTrialRequest req) {
        Enquiry enquiry = findById(id);
        if (enquiry.getStatus() == EnquiryStatus.CONVERTED || enquiry.getStatus() == EnquiryStatus.LOST) {
            throw new BadRequestException("ENQUIRY_CLOSED", "Cannot book a trial for a closed enquiry.");
        }
        TrainingApi.BookedTrialResult booked = trainingApi.bookTrial(new TrainingApi.BookTrialCommand(
                enquiry.getId(),
                enquiry.getFullName(),
                enquiry.getPhone(),
                enquiry.getVehicleType().name(),
                req.startsAt(),
                Boolean.TRUE.equals(enquiry.getWantsWomanInstructor()),
                Boolean.TRUE.equals(enquiry.getPickupRequired()),
                enquiry.getPickupAddress()
        ));
        enquiry.setTrialRequested(true);
        enquiry.setTrialLessonId(booked.trialLessonId());
        enquiry.setTrialAt(booked.startsAt());
        enquiry.setTrialInstructorName(booked.instructorName());
        enquiry.setTrialStatus(booked.status());
        enquiry.setStatus(EnquiryStatus.TRIAL_BOOKED);
        Enquiry saved = enquiryRepository.save(enquiry);
        return enquiryMapper.toDetailResponse(saved, followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id));
    }

    /**
     * Cancels a booked trial lesson without marking the enquiry lost (L1).
     */
    @Transactional
    public EnquiryDetailResponse cancelTrial(UUID id, CancelTrialRequest req) {
        Enquiry enquiry = findById(id);
        if (enquiry.getStatus() == EnquiryStatus.CONVERTED || enquiry.getStatus() == EnquiryStatus.LOST) {
            throw new BadRequestException("ENQUIRY_CLOSED", "Cannot cancel a trial for a closed enquiry.");
        }
        if (enquiry.getTrialLessonId() == null) {
            throw new BadRequestException("NO_TRIAL_BOOKED", "This enquiry does not have a booked trial lesson.");
        }
        String reason = (req != null && req.reason() != null && !req.reason().isBlank())
                ? req.reason().trim()
                : "Cancelled by staff";
        // Do not swallow TrainingApi exceptions inside the same transaction (E5).
        trainingApi.cancelTrial(enquiry.getTrialLessonId(), reason);

        enquiry.setTrialStatus("CANCELLED");
        if (enquiry.getStatus() == EnquiryStatus.TRIAL_BOOKED) {
            enquiry.setStatus(EnquiryStatus.CONTACTED);
        }
        Enquiry saved = enquiryRepository.save(enquiry);
        return enquiryMapper.toDetailResponse(saved, followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id));
    }

    /**
     * Reopens a LOST enquiry back to CONTACTED with a scheduled follow-up (L31).
     */
    @Transactional
    public EnquiryDetailResponse reopen(UUID id, ReopenEnquiryRequest req) {
        Enquiry enquiry = findById(id);
        if (enquiry.getStatus() != EnquiryStatus.LOST) {
            throw new ConflictException("ENQUIRY_NOT_LOST", "Only a LOST enquiry can be reopened.");
        }
        enquiry.setStatus(EnquiryStatus.CONTACTED);
        enquiry.setLostReason(null);
        enquiry.setNextFollowUpAt(req.nextFollowUpAt());
        Enquiry saved = enquiryRepository.save(enquiry);
        return enquiryMapper.toDetailResponse(saved, followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id));
    }

    @Transactional
    public EnquiryDetailResponse markLost(UUID id, MarkEnquiryLostRequest req) {
        Enquiry enquiry = findById(id);
        if (enquiry.getStatus() == EnquiryStatus.CONVERTED) {
            throw new BadRequestException("ENQUIRY_CONVERTED", "A converted enquiry cannot be marked as lost.");
        }
        if (enquiry.getTrialLessonId() != null) {
            // Do not catch TrainingApi exceptions inside the same transaction (E5),
            // as doing so leaves a rollback-only transaction in PostgreSQL/Spring.
            trainingApi.cancelTrial(enquiry.getTrialLessonId(), req.lostReason().trim());
            enquiry.setTrialStatus("CANCELLED");
        }
        enquiry.setStatus(EnquiryStatus.LOST);
        enquiry.setLostReason(req.lostReason().trim());
        enquiry.setNextFollowUpAt(null);
        Enquiry saved = enquiryRepository.save(enquiry);
        return enquiryMapper.toDetailResponse(saved, followUpRepository.findByEnquiryIdOrderByDoneAtDesc(id));
    }

    /**
     * Idempotent conversion: converting the same enquiry twice returns the existing learner
     * without creating a duplicate or re-publishing EnquiryConverted.
     */
    @Transactional
    public LearnerDetailResponse convert(UUID id, ConvertEnquiryRequest req) {
        Enquiry enquiry = findById(id);
        if (enquiry.getStatus() == EnquiryStatus.CONVERTED && enquiry.getLearnerId() != null) {
            Learner existing = learnerRepository.findById(enquiry.getLearnerId())
                    .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Converted learner not found."));
            return learnerMapper.toDetailResponse(existing, null);
        }
        Optional<Learner> byEnquiry = learnerRepository.findByEnquiryId(enquiry.getId());
        if (byEnquiry.isPresent()) {
            return learnerMapper.toDetailResponse(byEnquiry.get(), null);
        }
        if (enquiry.getStatus() == EnquiryStatus.LOST) {
            throw new BadRequestException("ENQUIRY_LOST", "Lost enquiry cannot be converted.");
        }

        LocalDate dob = req != null && req.dateOfBirth() != null ? req.dateOfBirth() : enquiry.getDateOfBirth();
        if (dob == null) {
            throw new BadRequestException("DOB_REQUIRED", "dateOfBirth is required to convert an enquiry to a learner.");
        }

        // L41: accept email during convert if provided, otherwise fall back to enquiry email.
        String email = firstNonBlank(req != null ? normalizeEmail(req.email()) : null, enquiry.getEmail());
        if (email != null) {
            learnerRepository.findByEmailIgnoreCase(email).ifPresent(other -> {
                throw new ConflictException("EMAIL_IN_USE", "Learner " + other.getLearnerNo()
                        + " already uses this email. Enrol that learner in the new course, or correct the enquiry's email.");
            });
            enquiry.setEmail(email);
        }

        // L34: only copy the enquirer as parent when relation is father, mother, or guardian.
        boolean enquirerIsParent = isParentRelation(enquiry.getEnquirerRelation());
        String parentName = firstNonBlank(
                req != null ? req.parentName() : null,
                enquirerIsParent ? enquiry.getEnquirerName() : null);
        String parentPhone = firstNonBlank(
                req != null ? req.parentPhone() : null,
                enquirerIsParent ? enquiry.getEnquirerPhone() : null);
        String parentEmail = normalizeEmail(req != null ? req.parentEmail() : null);

        // L2 / E2: preserve hasLearnerLicence and preferred lesson days/times.
        Learner learner = Learner.builder()
                .learnerNo(numberGenerator.nextLearnerNo())
                .enquiryId(enquiry.getId())
                .fullName(enquiry.getFullName())
                .phone(enquiry.getPhone())
                .email(email)
                .dateOfBirth(dob)
                .gender(req != null ? trimOrNull(req.gender()) : null)
                .address(req != null ? trimOrNull(req.address()) : null)
                .pickupRequired(Boolean.TRUE.equals(enquiry.getPickupRequired()))
                .pickupAddress(enquiry.getPickupAddress())
                .pickupArea(enquiry.getPickupArea())
                .pickupLat(enquiry.getPickupLat())
                .pickupLng(enquiry.getPickupLng())
                .wantsWomanInstructor(Boolean.TRUE.equals(enquiry.getWantsWomanInstructor()))
                .hasLearnerLicence(Boolean.TRUE.equals(enquiry.getHasLearnerLicence()))
                .preferredDays(enquiry.getPreferredDays() == null ? null : enquiry.getPreferredDays().clone())
                .preferredTimeFrom(enquiry.getPreferredTimeFrom())
                .preferredTimeTo(enquiry.getPreferredTimeTo())
                .parentName(parentName)
                .parentPhone(parentPhone)
                .parentEmail(parentEmail)
                .parentCanView(req != null && Boolean.TRUE.equals(req.parentCanView()))
                .status(LearnerStatus.ACTIVE)
                .currentCourseCode(enquiry.getCourseCode())
                .currentCourseName(enquiry.getCourseName())
                .lessonsTotal(0)
                .lessonsUsed(0)
                .lessonsRemaining(0)
                .feeDue(BigDecimal.ZERO)
                .documentsComplete(false)
                .build();

        Learner savedLearner = learnerRepository.save(learner);

        Instant now = Instant.now();
        enquiry.setStatus(EnquiryStatus.CONVERTED);
        enquiry.setLearnerId(savedLearner.getId());
        enquiry.setConvertedAt(now);
        enquiry.setNextFollowUpAt(null);
        enquiryRepository.save(enquiry);

        eventPublisher.publishEvent(new EnquiryConverted(
                enquiry.getId(),
                enquiry.getEnquiryNo(),
                savedLearner.getId(),
                savedLearner.getLearnerNo(),
                BusinessTime.toBusinessDate(enquiry.getCreatedAt()),
                now
        ));

        return learnerMapper.toDetailResponse(savedLearner, null);
    }

    private Enquiry findById(UUID id) {
        return enquiryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ENQUIRY_NOT_FOUND", "Enquiry not found."));
    }

    private String resolveCourseName(String courseCode) {
        if (courseCode == null) {
            return null;
        }
        return courseRepository.findByCode(courseCode)
                .map(Course::getName)
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Unknown course code: " + courseCode));
    }

    private boolean isOpen(EnquiryStatus status) {
        return status != EnquiryStatus.CONVERTED && status != EnquiryStatus.LOST;
    }

    private boolean isParentRelation(String relation) {
        if (relation == null || relation.isBlank()) {
            return false;
        }
        return PARENT_RELATIONS.contains(relation.trim().toLowerCase(Locale.ROOT));
    }

    private String normalizeUpper(String s) {
        return (s == null || s.isBlank()) ? null : s.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeEmail(String s) {
        return (s == null || s.isBlank()) ? null : s.trim().toLowerCase(Locale.ROOT);
    }

    private String trimOrNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private String firstNonBlank(String primary, String fallback) {
        if (primary != null && !primary.isBlank()) return primary.trim();
        return trimOrNull(fallback);
    }

    private String[] toArray(List<String> list) {
        if (list == null || list.isEmpty()) {
            return null;
        }
        return list.stream().filter(s -> s != null && !s.isBlank()).map(String::trim).toArray(String[]::new);
    }
}
