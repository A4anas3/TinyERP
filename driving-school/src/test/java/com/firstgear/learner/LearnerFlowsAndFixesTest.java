package com.firstgear.learner;

import com.firstgear.learner.dto.request.AddDocumentRequest;
import com.firstgear.learner.dto.request.AddGovernmentFeeRequest;
import com.firstgear.learner.dto.request.BookRtoTestRequest;
import com.firstgear.learner.dto.request.CancelEnrolmentRequest;
import com.firstgear.learner.dto.request.ConvertEnquiryRequest;
import com.firstgear.learner.dto.request.CreateEnquiryRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.request.MarkEnquiryLostRequest;
import com.firstgear.learner.dto.request.RecordTestResultRequest;
import com.firstgear.learner.dto.request.ReopenEnquiryRequest;
import com.firstgear.learner.dto.request.SignFormRequest;
import com.firstgear.learner.dto.request.SubmitReviewRequest;
import com.firstgear.learner.dto.request.UpdateEnquiryRequest;
import com.firstgear.learner.dto.request.UpdateLearnerRequest;
import com.firstgear.learner.dto.request.UpdateLicenceCaseRequest;
import com.firstgear.learner.dto.response.ChildSummaryResponse;
import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.dto.response.EnquiryDetailResponse;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.dto.response.GovernmentFeeResponse;
import com.firstgear.learner.dto.response.GovernmentFeeSubmittedResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.dto.response.SignedFormConfirmationResponse;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.Review;
import com.firstgear.learner.entity.ReviewOfferStatus;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.ReviewRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.learner.service.EnquiryService;
import com.firstgear.learner.service.EnrolmentService;
import com.firstgear.learner.service.LearnerDocumentService;
import com.firstgear.learner.service.LearnerService;
import com.firstgear.learner.service.LicenceCaseService;
import com.firstgear.learner.service.LicenceReminderJob;
import com.firstgear.learner.service.ReviewService;
import com.firstgear.learner.service.RtoTestService;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.event.EventListener;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Import(LearnerFlowsAndFixesTest.EventRecorderConfig.class)
class LearnerFlowsAndFixesTest extends IntegrationTestBase {

    private static final String TINY_PNG_B64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

    @TestConfiguration
    static class EventRecorderConfig {
        @Bean
        EventRecorder eventRecorder() {
            return new EventRecorder();
        }
    }

    static class EventRecorder {
        final List<EnrolmentActivated> activations = new ArrayList<>();

        @EventListener
        void onActivated(EnrolmentActivated event) {
            activations.add(event);
        }

        void clear() {
            activations.clear();
        }
    }

    @Autowired private EnquiryService enquiryService;
    @Autowired private LearnerService learnerService;
    @Autowired private LearnerDocumentService documentService;
    @Autowired private EnrolmentService enrolmentService;
    @Autowired private LicenceCaseService licenceCaseService;
    @Autowired private RtoTestService rtoTestService;
    @Autowired private LicenceReminderJob licenceReminderJob;
    @Autowired private ReviewService reviewService;
    @Autowired private FileStorageService fileStorageService;
    @Autowired private ApplicationEventPublisher eventPublisher;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private EventRecorder eventRecorder;

    @Autowired private EnquiryRepository enquiryRepository;
    @Autowired private LearnerRepository learnerRepository;
    @Autowired private EnrolmentRepository enrolmentRepository;
    @Autowired private LicenceCaseRepository licenceCaseRepository;
    @Autowired private RtoTestRepository rtoTestRepository;
    @Autowired private ReviewRepository reviewRepository;

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
        eventRecorder.clear();
    }

    private void auth(String role, String email) {
        String token = TestTokens.token(role, email);
        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "HS256")
                .subject(UUID.randomUUID().toString())
                .claim("email", email)
                .claim("roles", List.of(role))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private String uploadDummyDoc(String fileName) {
        return fileStorageService.saveInternalBytes(
                "learner-docs", fileName, "image/png", Base64.getDecoder().decode(TINY_PNG_B64));
    }

    private Learner createVerifiedLearner(String email, LocalDate dob) {
        Learner learner = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-" + UUID.randomUUID().toString().substring(0, 8))
                .fullName("Verified Learner")
                .phone("9876543210")
                .email(email)
                .dateOfBirth(dob)
                .status(LearnerStatus.ACTIVE)
                .documentsComplete(false)
                .build());
        for (DocumentType dt : LearnerDocumentService.REQUIRED_BASE_DOCS) {
            DocumentResponse doc = documentService.addDocument(learner.getId(),
                    new AddDocumentRequest(dt, dt == DocumentType.ID_PROOF ? "1234" : null,
                            uploadDummyDoc(dt.name() + ".png"), dt.name() + ".png", "image/png"));
            documentService.verifyDocument(doc.id());
        }
        return learnerRepository.findById(learner.getId()).orElseThrow();
    }

    private SignedFormConfirmationResponse sign(EnrolmentResponse enr) {
        EnrolmentFormLinkResponse link = enrolmentService.sendForm(enr.id());
        String token = link.formPath().substring(link.formPath().lastIndexOf('/') + 1);
        return enrolmentService.signForm(token, new SignFormRequest("Test Signer", TINY_PNG_B64, true), "10.0.0.1");
    }

    // ------------------------------------------------------------------
    // 01-1 + L2 + L34 + L41 + E2: conversion copies all fields, idempotent,
    // parent only for father/mother/guardian, email optional with canLogin,
    // EnrolmentActivated carries preferences.
    // ------------------------------------------------------------------
    @Test
    void test01_1_l2_l34_l41_e2_convertAndPreferencesFlow() {
        auth("STAFF", "staff@example.test");

        EnquiryDetailResponse enq = enquiryService.create(new CreateEnquiryRequest(
                "Priya Deshmukh", "9876501111", null, LocalDate.of(2002, 4, 15),
                "Rahul Friend", "friend", "9876502222",
                EnquirySource.CALL, VehicleType.CAR, "CAR_LICENCE",
                true, List.of("MON", "WED", "FRI"), LocalTime.of(7, 0), LocalTime.of(8, 30),
                true, "12 FC Road, Pune", "Shivajinagar", null, null,
                true, false, null, null
        ));

        // Convert with email supplied on convert (L41)
        LearnerDetailResponse first = enquiryService.convert(enq.id(),
                new ConvertEnquiryRequest(null, "priya@example.test", "FEMALE", "Pune",
                        null, null, null, false));
        assertThat(first.canLogin()).isTrue();
        // L34: enquirer was a "friend", NOT copied as parent
        assertThat(first.parentName()).isNull();
        assertThat(first.parentPhone()).isNull();

        // Idempotent second convert returns exact same learner
        LearnerDetailResponse second = enquiryService.convert(enq.id(), null);
        assertThat(second.id()).isEqualTo(first.id());

        // Check preferences saved on Learner (L2) and emitted in EnrolmentActivated (E2)
        Learner stored = learnerRepository.findById(first.id()).orElseThrow();
        assertThat(stored.getHasLearnerLicence()).isTrue();
        assertThat(stored.getPreferredDays()).containsExactly("MON", "WED", "FRI");
        assertThat(stored.getPreferredTimeFrom()).isEqualTo(LocalTime.of(7, 0));
        assertThat(stored.getPreferredTimeTo()).isEqualTo(LocalTime.of(8, 30));

        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                first.id(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        sign(enr);

        assertThat(eventRecorder.activations).hasSize(1);
        EnrolmentActivated act = eventRecorder.activations.get(0);
        assertThat(act.hasLearnerLicence()).isTrue();
        assertThat(act.preferredDays()).containsExactly("MON", "WED", "FRI");
        assertThat(act.preferredTimeFrom()).isEqualTo(LocalTime.of(7, 0));
        assertThat(act.preferredTimeTo()).isEqualTo(LocalTime.of(8, 30));

        // Also verify father relation IS copied as parent (L34)
        EnquiryDetailResponse enqParent = enquiryService.create(new CreateEnquiryRequest(
                "Kiran Joshi", "9876503333", null, LocalDate.of(2005, 1, 1),
                "Suresh Joshi", "Father", "9876504444",
                EnquirySource.WALK_IN, VehicleType.SCOOTER, "TWO_WHEELER",
                false, null, null, null, false, null, null, null, null,
                false, false, null, null
        ));
        LearnerDetailResponse child = enquiryService.convert(enqParent.id(),
                new ConvertEnquiryRequest(null, null, null, null, null, null, "father@example.test", true));
        assertThat(child.parentName()).isEqualTo("Suresh Joshi");
        assertThat(child.parentPhone()).isEqualTo("9876504444");
        assertThat(child.canLogin()).isFalse();
    }

    private EnquiryDetailResponse enquiry(String name, String phone, String email, LocalDate dob) {
        return enquiryService.create(new CreateEnquiryRequest(
                name, phone, email, dob, null, null, null, EnquirySource.CALL, VehicleType.CAR, "CAR_LEARNER",
                false, null, null, null, false, null, null, null, null, false, false, null, null));
    }

    private ConvertEnquiryRequest choice(EnquiryDetailResponse enquiry, UUID existing, Set<UUID> reviewed) {
        return new ConvertEnquiryRequest(null, null, null, null, null, null, null, false,
                existing, reviewed, enquiry.version());
    }

    @Test
    void returningLearnerKeepsOriginalProfileAndBothEnquiries() {
        auth("STAFF", "staff@example.test");
        var first = enquiry("Asha", "09876543210", "asha@example.test", LocalDate.of(1999, 2, 1));
        var original = enquiryService.convert(first.id(), null);
        var repeat = enquiry("Asha Patil", "+91 98765-43210", "new@example.test", null);
        assertThat(enquiryService.learnerMatches(repeat.id(), null)).singleElement().satisfies(match -> {
            assertThat(match.id()).isEqualTo(original.id());
            assertThat(match.emailMatch()).isFalse();
        });
        assertThatThrownBy(() -> enquiryService.convert(repeat.id(), null))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "LEARNER_REVIEW_REQUIRED");
        assertThatThrownBy(() -> enquiryService.convert(repeat.id(), choice(repeat, UUID.randomUUID(), null)))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "LEARNER_MATCH_CHANGED");
        assertThat(enquiryService.getDetail(repeat.id()).status()).isEqualTo(EnquiryStatus.NEW);

        var link = choice(repeat, original.id(), null);
        var beforeLink = learnerService.getDetail(original.id());
        assertThat(enquiryService.convert(repeat.id(), link)).isEqualTo(beforeLink);
        assertThat(enquiryService.convert(repeat.id(), link).id()).isEqualTo(original.id());
        assertThat(learnerRepository.count()).isOne();
        assertThat(enquiryService.getDetail(repeat.id()).nextFollowUpAt()).isNull();
        assertThat(enquiryService.getDetail(repeat.id()).learnerId()).isEqualTo(original.id());
        assertThat(learnerService.getHistory(original.id()).enquiries()).extracting("id")
                .containsExactlyInAnyOrder(first.id(), repeat.id());
        assertThat(jdbcTemplate.queryForObject("SELECT sum(enquiries_converted) FROM finance.daily_summary", Long.class))
                .isEqualTo(2L);
    }

    @Test
    void sharedPhoneRequiresReviewAndAUniqueEmail() {
        auth("STAFF", "staff@example.test");
        var dob = LocalDate.of(2001, 4, 15);
        var first = enquiry("Asha", "9876543210", "asha@example.test", dob);
        var original = enquiryService.convert(first.id(), null);
        var sibling = enquiry("Vinay", "0091 9876543210", null, dob);
        var reviewed = Set.of(original.id());
        var second = enquiryService.convert(sibling.id(), choice(sibling, null, reviewed));
        assertThat(second.id()).isNotEqualTo(original.id());
        var third = enquiry("Anita", "9876543210", null, dob);
        assertThatThrownBy(() -> enquiryService.convert(third.id(), choice(third, null, reviewed)))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "LEARNER_REVIEW_REQUIRED");
        var sameEmail = enquiry("Asha", "9876543210", "ASHA@example.test", dob);
        assertThatThrownBy(() -> enquiryService.convert(sameEmail.id(), choice(sameEmail, second.id(), null)))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "EMAIL_IN_USE");
        assertThatThrownBy(() -> enquiryService.convert(sameEmail.id(), choice(sameEmail, null, Set.of(original.id(), second.id()))))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "EMAIL_IN_USE");

        var differentPhone = enquiry("Asha", "9333333333", null, null);
        var typedEmail = new ConvertEnquiryRequest(null, "ASHA@example.test", null, null, null, null, null, false,
                original.id(), null, differentPhone.version());
        assertThat(enquiryService.learnerMatches(differentPhone.id(), typedEmail)).singleElement()
                .satisfies(match -> assertThat(match.emailMatch()).isTrue());
        assertThat(enquiryService.convert(differentPhone.id(), typedEmail).id()).isEqualTo(original.id());
        assertThat(learnerRepository.count()).isEqualTo(2);
    }

    @Test
    void concurrentConversionsCannotSilentlyDuplicateAProfile() throws Exception {
        auth("STAFF", "staff@example.test");
        var first = enquiry("Asha", "9876543210", null, LocalDate.of(2001, 4, 15));
        var repeat = enquiry("Asha", "09876543210", null, LocalDate.of(2001, 4, 15));
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var results = List.of(first, repeat).stream().map(enq -> pool.submit(() -> {
                auth("STAFF", "staff@example.test");
                try {
                    start.await(10, TimeUnit.SECONDS);
                    enquiryService.convert(enq.id(), null);
                    return "CONVERTED";
                } catch (ConflictException conflict) {
                    return conflict.getCode();
                } finally {
                    SecurityContextHolder.clearContext();
                }
            })).toList();
            assertThat(List.of(results.get(0).get(15, TimeUnit.SECONDS), results.get(1).get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder("CONVERTED", "LEARNER_REVIEW_REQUIRED");
        }
        assertThat(learnerRepository.count()).isOne();
    }

    // ------------------------------------------------------------------
    // 01-2: 1 day short of 18 refused; on 18th birthday accepted.
    // ------------------------------------------------------------------
    @Test
    void test01_2_minAgeCheckOnBirthday() {
        auth("STAFF", "staff@example.test");
        LocalDate today = BusinessTime.today();

        Learner tooYoung = createVerifiedLearner("young@example.test", today.minusYears(18).plusDays(1));
        assertThatThrownBy(() -> enrolmentService.create(new CreateEnrolmentRequest(
                tooYoung.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO)))
                .isInstanceOf(BadRequestException.class);

        Learner exactly18 = createVerifiedLearner("adult@example.test", today.minusYears(18));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                exactly18.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        assertThat(enr.status()).isEqualTo(EnrolmentStatus.DRAFT);
    }

    // ------------------------------------------------------------------
    // 01-3 + L14 + L20 + L29 + L39 + L18: licence dates, RTO test rules.
    // ------------------------------------------------------------------
    @Test
    void test01_3_l14_l20_l29_l39_l18_licenceAndRtoTestRules() {
        auth("STAFF", "staff@example.test");
        LocalDate today = BusinessTime.today();
        Learner learner = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-LIC1")
                .fullName("Licence Test Learner")
                .phone("9876511111")
                .email("lic@example.test")
                .dateOfBirth(LocalDate.of(2000, 1, 1))
                .status(LearnerStatus.ACTIVE)
                .documentsComplete(false)
                .build());

        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        sign(enr);

        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR).orElseThrow();

        // L29: cannot jump straight from DOCS_PENDING to PASSED
        assertThatThrownBy(() -> licenceCaseService.update(lc.getId(), new UpdateLicenceCaseRequest(
                null, LicenceStage.PASSED, null, null, null, null, null, null, "jump", lc.getVersion())))
                .isInstanceOf(ConflictException.class);

        // L29: cannot set future llIssuedOn or expiry before issue
        assertThatThrownBy(() -> licenceCaseService.update(lc.getId(), new UpdateLicenceCaseRequest(
                null, null, null, "LL-1", today.plusDays(1), null, null, null, null, lc.getVersion())))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> licenceCaseService.update(lc.getId(), new UpdateLicenceCaseRequest(
                null, null, null, "LL-1", today.minusDays(5), today.minusDays(10), null, null, null, lc.getVersion())))
                .isInstanceOf(BadRequestException.class);

        // L14: cannot book LL test before documents complete
        assertThatThrownBy(() -> rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.LEARNER_LICENCE, Instant.now().plus(2, ChronoUnit.DAYS), "Pune RTO", "LLREF")))
                .isInstanceOf(BadRequestException.class);

        // Complete docs -> DOCS_COLLECTED
        for (DocumentType dt : LearnerDocumentService.REQUIRED_BASE_DOCS) {
            DocumentResponse d = documentService.addDocument(learner.getId(),
                    new AddDocumentRequest(dt, null, uploadDummyDoc(dt.name() + ".png"), dt.name() + ".png", "image/png"));
            documentService.verifyDocument(d.id());
        }

        // L14: cannot book test in the past
        assertThatThrownBy(() -> rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.LEARNER_LICENCE, Instant.now().minus(1, ChronoUnit.HOURS), "Pune RTO", "PAST")))
                .isInstanceOf(BadRequestException.class);

        // Book LL test, then test L20 (cannot record PASSED before slotAt)
        RtoTestResponse llTest = rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.LEARNER_LICENCE, Instant.now().plus(2, ChronoUnit.DAYS), "Pune RTO", "LLREF1"));
        assertThatThrownBy(() -> rtoTestService.recordResult(llTest.id(), new RecordTestResultRequest(
                RtoTestStatus.PASSED, "early", "MH12-LL-1", today)))
                .isInstanceOf(BadRequestException.class);

        // Move slot into past to record LL result (L39 requires llNumber + llIssuedOn)
        RtoTest llEntity = rtoTestRepository.findById(llTest.id()).orElseThrow();
        llEntity.setSlotAt(Instant.now().minus(2, ChronoUnit.HOURS));
        rtoTestRepository.save(llEntity);

        assertThatThrownBy(() -> rtoTestService.recordResult(llTest.id(), new RecordTestResultRequest(
                RtoTestStatus.PASSED, "missing ll")))
                .isInstanceOf(BadRequestException.class);

        rtoTestService.recordResult(llTest.id(), new RecordTestResultRequest(
                RtoTestStatus.PASSED, "passed", "MH12-LL-100", today));

        LicenceCase afterLl = licenceCaseRepository.findById(lc.getId()).orElseThrow();
        assertThat(afterLl.getStage()).isEqualTo(LicenceStage.LL_ISSUED);
        assertThat(afterLl.getLlNumber()).isEqualTo("MH12-LL-100");

        // Exact 01-3 date boundaries: set LL issued 35 days ago so eligible = -5 days, expires = issued + 6 months
        LocalDate llIssued = today.minusDays(25); // eligible in +5 days
        afterLl.setLlIssuedOn(llIssued);
        afterLl.setDlEligibleOn(llIssued.plusDays(30));
        afterLl.setLlExpiresOn(llIssued.plusMonths(6));
        licenceCaseRepository.save(afterLl);

        // Day before eligibility -> refused
        Instant tooEarly = BusinessTime.atStartOfDay(afterLl.getDlEligibleOn().minusDays(1)).plusHours(10).toInstant();
        assertThatThrownBy(() -> rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.DRIVING, tooEarly, "Pune RTO", "DL-EARLY")))
                .isInstanceOf(BadRequestException.class);

        // Day after expiry -> refused
        Instant afterExpiry = BusinessTime.atStartOfDay(afterLl.getLlExpiresOn().plusDays(1)).plusHours(10).toInstant();
        assertThatThrownBy(() -> rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.DRIVING, afterExpiry, "Pune RTO", "DL-EXP")))
                .isInstanceOf(BadRequestException.class);

        // On eligibility day -> accepted
        Instant eligibleDay = BusinessTime.atStartOfDay(afterLl.getDlEligibleOn()).plusHours(10).toInstant();
        RtoTestResponse dlTest = rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.DRIVING, eligibleDay, "Pune RTO", "DL-OK"));
        assertThat(dlTest.attemptNo()).isEqualTo(1);

        // Fail DL test (L18 persists suggestedRetestOn and sets extraLessonsPath)
        RtoTest dlEntity = rtoTestRepository.findById(dlTest.id()).orElseThrow();
        dlEntity.setSlotAt(Instant.now().minus(1, ChronoUnit.HOURS));
        rtoTestRepository.save(dlEntity);

        RtoTestResponse failed = rtoTestService.recordResult(dlTest.id(), new RecordTestResultRequest(
                RtoTestStatus.FAILED, "Stalled on hill"));
        assertThat(failed.suggestedRetestDate()).isNotNull();
        assertThat(failed.extraLessonsPath()).contains(learner.getId().toString());
        assertThat(rtoTestRepository.findById(dlTest.id()).orElseThrow().getSuggestedRetestOn())
                .isEqualTo(failed.suggestedRetestDate());
    }

    // ------------------------------------------------------------------
    // 01-4 + L30 + L37 + L28: no activation without signature, minimal
    // confirmation DTO, magic bytes check, duplicate open enrolment refused.
    // ------------------------------------------------------------------
    @Test
    void test01_4_l28_l30_l37_signatureAndDuplicateEnrolment() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("sig@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));

        // L28: duplicate open enrolment for same non-Refresher course refused
        assertThatThrownBy(() -> enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO)))
                .isInstanceOf(ConflictException.class);

        // Cannot activate unsigned
        assertThatThrownBy(() -> enrolmentService.activate(enr.id()))
                .isInstanceOf(BadRequestException.class);

        // L37: reject fake PNG bytes
        EnrolmentFormLinkResponse link = enrolmentService.sendForm(enr.id());
        String rawToken = link.formPath().substring(link.formPath().lastIndexOf('/') + 1);
        String fakePng = Base64.getEncoder().encodeToString("not-a-real-png-image".getBytes());
        assertThatThrownBy(() -> enrolmentService.signForm(rawToken, new SignFormRequest("A", fakePng, true), "1.2.3.4"))
                .isInstanceOf(BadRequestException.class);

        // Real PNG succeeds and returns minimal SignedFormConfirmationResponse (L30)
        SignedFormConfirmationResponse conf = enrolmentService.signForm(
                rawToken, new SignFormRequest("Verified Learner", TINY_PNG_B64, true), "1.2.3.4");
        assertThat(conf.enrolmentNo()).isEqualTo(enr.enrolmentNo());
        assertThat(conf.learnerName()).isEqualTo("Verified Learner");
        assertThat(conf.courseName()).isEqualTo("Car Learner Course");
        assertThat(conf.signedAt()).isNotNull();

        // Reusing token fails
        assertThatThrownBy(() -> enrolmentService.signForm(
                rawToken, new SignFormRequest("Verified Learner", TINY_PNG_B64, true), "1.2.3.4"))
                .isInstanceOf(ConflictException.class);
    }

    // ------------------------------------------------------------------
    // 01-5 + L3 + L35: partial PATCH updates live copies without touching
    // enrolment snapshot, DOB correction checks min age.
    // ------------------------------------------------------------------
    @Test
    void test01_5_l3_l35_partialPatchAndSnapshotSafety() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("patch@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        sign(enr);

        // Partial PATCH changing only phone keeps email, name, etc.
        Long currentVersion = learnerRepository.findById(learner.getId()).orElseThrow().getVersion();
        LearnerDetailResponse updated = learnerService.update(learner.getId(), new UpdateLearnerRequest(
                null, "9999988888", null, null, null, null, null, null, null, null, null, null, null, null, null, null,
                currentVersion));
        assertThat(updated.phone()).isEqualTo("9999988888");
        assertThat(updated.fullName()).isEqualTo("Verified Learner");
        assertThat(updated.email()).isEqualTo("patch@example.test");

        // Live copy on licence_case updated; snapshot on enrolment untouched
        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR).orElseThrow();
        assertThat(lc.getLearnerPhone()).isEqualTo("9999988888");
        Enrolment enrEntity = enrolmentRepository.findById(enr.id()).orElseThrow();
        assertThat(enrEntity.getLearnerPhone()).isEqualTo("9876543210");

        // L3: DOB making learner underage is refused
        assertThatThrownBy(() -> learnerService.update(learner.getId(), new UpdateLearnerRequest(
                null, null, null, BusinessTime.today().minusYears(16), null, null, null, null, null, null, null, null,
                null, null, null, null, updated.version())))
                .isInstanceOf(BadRequestException.class);
    }

    // ------------------------------------------------------------------
    // 01-6 + L13 + L33: reminders deduplicate and catch up missed step,
    // LL expiry notifies learner and staff.
    // ------------------------------------------------------------------
    @Test
    void test01_6_l13_l33_reminderCatchUpAndExpiryNotifications() {
        Learner learner = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-REM")
                .fullName("Reminder Learner")
                .phone("9876555555")
                .email("rem@example.test")
                .dateOfBirth(LocalDate.of(2000, 1, 1))
                .status(LearnerStatus.ACTIVE)
                .build());

        LocalDate today = BusinessTime.today();
        // 28 days left -> missed 30D mark, should catch up 30D step once (L13)
        licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .learnerEmail(learner.getEmail())
                .vehicleType(VehicleType.CAR)
                .handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.LL_ISSUED)
                .llIssuedOn(today.minusMonths(5))
                .dlEligibleOn(today.minusMonths(4))
                .llExpiresOn(today.plusDays(28))
                .build());

        licenceReminderJob.runForDate(today);
        licenceReminderJob.runForDate(today);
        licenceReminderJob.runForDate(today.plusDays(1)); // 27 days left -> still 30D step, must NOT resend

        Integer reminderCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LL_EXPIRY_REMINDER'",
                Integer.class);
        assertThat(reminderCount).isEqualTo(1);

        // L33: past expiry transitions to LL_EXPIRED and notifies learner + staff
        licenceReminderJob.runForDate(today.plusDays(35));
        Integer expiredLearnerNotif = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LL_EXPIRED'", Integer.class);
        Integer expiredStaffNotif = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LL_EXPIRED_STAFF'", Integer.class);
        assertThat(expiredLearnerNotif).isEqualTo(1);
        assertThat(expiredStaffNotif).isEqualTo(1);
    }

    // ------------------------------------------------------------------
    // 01-7 + L11 + L27: learner A cannot attach/read learner B's file;
    // parent without permission gets 403; parent with permission sees test & mock readiness.
    // ------------------------------------------------------------------
    @Test
    void test01_7_l11_l27_documentIsolationAndParentView() {
        auth("STAFF", "staff@example.test");
        Learner a = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-A").fullName("Learner A").phone("9876500100").email("a@example.test")
                .parentEmail("parent@example.test").parentCanView(false)
                .dateOfBirth(LocalDate.of(2000, 1, 1)).status(LearnerStatus.ACTIVE).build());
        Learner b = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-B").fullName("Learner B").phone("9876500200").email("b@example.test")
                .dateOfBirth(LocalDate.of(2000, 1, 1)).status(LearnerStatus.ACTIVE).build());

        String bFile = uploadDummyDoc("b-id.png");
        documentService.addDocument(b.getId(),
                new AddDocumentRequest(DocumentType.ID_PROOF, "9999", bFile, "b-id.png", "image/png"));

        // Learner A cannot list B's documents
        auth("LEARNER", "a@example.test");
        assertThatThrownBy(() -> documentService.listDocuments(b.getId()))
                .isInstanceOf(ForbiddenException.class);

        // L11: Learner A cannot attach B's already-used filePath or a signature path
        assertThatThrownBy(() -> documentService.addDocument(a.getId(),
                new AddDocumentRequest(DocumentType.ID_PROOF, "1111", bFile, "stolen.png", "image/png")))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> documentService.addDocument(a.getId(),
                new AddDocumentRequest(DocumentType.ID_PROOF, "1111", "signatures/secret.png", "sig.png", "image/png")))
                .isInstanceOf(ForbiddenException.class);

        // Parent without permission gets 403
        auth("PARENT", "parent@example.test");
        assertThatThrownBy(() -> learnerService.getMyChildren())
                .isInstanceOf(ForbiddenException.class);

        // Enable parent view + add booked test & mock readiness (L27)
        auth("STAFF", "staff@example.test");
        a.setParentCanView(true);
        learnerRepository.save(a);
        LicenceCase lc = licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(a.getId()).learnerName(a.getFullName()).learnerPhone(a.getPhone())
                .vehicleType(VehicleType.CAR).handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.LL_ISSUED).mockReady(true).mockLastScore(85).build());
        Instant nextSlot = Instant.now().plus(4, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MICROS);
        rtoTestRepository.save(RtoTest.builder()
                .licenceCaseId(lc.getId()).learnerId(a.getId()).learnerName(a.getFullName())
                .testType(RtoTestType.DRIVING).attemptNo(1).slotAt(nextSlot).status(RtoTestStatus.BOOKED).build());

        auth("PARENT", "parent@example.test");
        List<ChildSummaryResponse> children = learnerService.getMyChildren();
        assertThat(children).hasSize(1);
        assertThat(children.get(0).nextTestAt()).isEqualTo(nextSlot);
        assertThat(children.get(0).nextTestType()).isEqualTo("DRIVING");
        assertThat(children.get(0).mockReady()).isTrue();
        assertThat(children.get(0).mockLastScore()).isEqualTo(85);
    }

    // ------------------------------------------------------------------
    // 01-8: second course reuses verified documents.
    // ------------------------------------------------------------------
    @Test
    void test01_8_secondCourseReusesVerifiedDocuments() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("second@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse first = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "TWO_WHEELER", VehicleType.SCOOTER, null, BigDecimal.ZERO));
        sign(first);

        EnrolmentResponse second = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        sign(second);

        LicenceCase carCase = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR).orElseThrow();
        assertThat(carCase.getStage()).isEqualTo(LicenceStage.DOCS_COLLECTED);
        assertThat(carCase.getMissingDocuments()).isNull();
    }

    // ------------------------------------------------------------------
    // L25 + L23 + L24 + E1 + L22 + L36 + L31 (reopen):
    // ------------------------------------------------------------------
    @Test
    void l25_cancelEnrolmentClosesLicenceCaseCancelsTestAndDropsLearner() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("cancel@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        sign(enr);

        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR).orElseThrow();
        lc.setStage(LicenceStage.LL_ISSUED);
        lc.setLlIssuedOn(BusinessTime.today().minusDays(40));
        lc.setDlEligibleOn(BusinessTime.today().minusDays(10));
        lc.setLlExpiresOn(BusinessTime.today().plusMonths(4));
        licenceCaseRepository.save(lc);

        RtoTestResponse test = rtoTestService.bookTest(lc.getId(), new BookRtoTestRequest(
                RtoTestType.DRIVING, Instant.now().plus(5, ChronoUnit.DAYS), "Pune RTO", "REF-C"));

        enrolmentService.cancel(enr.id(), new CancelEnrolmentRequest("Moved city"));

        Learner after = learnerRepository.findById(learner.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(LearnerStatus.DROPPED);
        assertThat(after.getCurrentEnrolmentId()).isNull();
        assertThat(after.getLessonsRemaining()).isZero();
        assertThat(licenceCaseRepository.findById(lc.getId()).orElseThrow().getStage()).isEqualTo(LicenceStage.CLOSED);
        assertThat(rtoTestRepository.findById(test.id()).orElseThrow().getStatus()).isEqualTo(RtoTestStatus.CANCELLED);
    }

    @Test
    void l23_governmentFeeRequestKeyIdempotencyAndConflict() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("fee@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR).orElseThrow();

        AddGovernmentFeeRequest req = new AddGovernmentFeeRequest(
                "RTO LL Fee", new BigDecimal("500.00"), BusinessTime.today(), "gov-req-1");
        GovernmentFeeSubmittedResponse r1 = licenceCaseService.addGovernmentFee(lc.getId(), req);
        GovernmentFeeSubmittedResponse r2 = licenceCaseService.addGovernmentFee(lc.getId(), req);
        assertThat(r2.feeId()).isEqualTo(r1.feeId());

        // Different payload with same requestKey -> 409
        assertThatThrownBy(() -> licenceCaseService.addGovernmentFee(lc.getId(), new AddGovernmentFeeRequest(
                "Different Fee", new BigDecimal("700.00"), BusinessTime.today(), "gov-req-1")))
                .isInstanceOf(ConflictException.class);

        List<GovernmentFeeResponse> list = licenceCaseService.listGovernmentFees(lc.getId());
        assertThat(list).hasSize(1);
    }

    @Test
    void e1_l24_lessonClosedIgnoresOtherEnrolmentAndCompletesWhenFinished() {
        auth("STAFF", "staff@example.test");
        Learner learner = createVerifiedLearner("comp@example.test", LocalDate.of(2000, 1, 1));
        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "TWO_WHEELER", VehicleType.SCOOTER, null, BigDecimal.ZERO));
        sign(enr);

        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        // E1: LessonClosed for a DIFFERENT enrolmentId must NOT overwrite counters
        tx.executeWithoutResult(status -> eventPublisher.publishEvent(new LessonClosed(
                UUID.randomUUID(), "LSN-OLD", "COMPLETED", "PACKAGE",
                UUID.randomUUID(), UUID.randomUUID(), "SC-1", UUID.randomUUID(), "Inst", "i@test",
                learner.getId(), learner.getFullName(), learner.getPhone(), learner.getEmail(),
                "OTHER", "Other", BusinessTime.today(), Instant.now().minusSeconds(1800), Instant.now(),
                30, 100, BigDecimal.valueOf(200), BigDecimal.ZERO, true,
                5, 5, 0, Instant.now()
        )));
        assertThat(learnerRepository.findById(learner.getId()).orElseThrow().getLessonsRemaining()).isEqualTo(10);

        // Mark licence case PASSED so completing the last lesson completes enrolment & learner (L24)
        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.SCOOTER).orElseThrow();
        lc.setStage(LicenceStage.PASSED);
        licenceCaseRepository.save(lc);

        tx.executeWithoutResult(status -> eventPublisher.publishEvent(new LessonClosed(
                UUID.randomUUID(), "LSN-LAST", "COMPLETED", "PACKAGE",
                enr.id(), UUID.randomUUID(), "SC-1", UUID.randomUUID(), "Inst", "i@test",
                learner.getId(), learner.getFullName(), learner.getPhone(), learner.getEmail(),
                "TWO_WHEELER", "Two Wheeler Course", BusinessTime.today(), Instant.now().minusSeconds(1800), Instant.now(),
                30, 120, BigDecimal.valueOf(200), BigDecimal.ZERO, true,
                10, 10, 0, Instant.now()
        )));

        assertThat(enrolmentRepository.findById(enr.id()).orElseThrow().getStatus()).isEqualTo(EnrolmentStatus.COMPLETED);
        assertThat(learnerRepository.findById(learner.getId()).orElseThrow().getStatus()).isEqualTo(LearnerStatus.COMPLETED);
    }

    @Test
    void l22_l36_reviewCreatesNextCourseEnquiryAndEnforces24hWindow() {
        auth("STAFF", "staff@example.test");
        Learner learner = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-REV").fullName("Review Learner").phone("9876599999").email("rev@example.test")
                .dateOfBirth(LocalDate.of(2000, 1, 1)).status(LearnerStatus.COMPLETED).build());
        Review review = reviewRepository.save(Review.builder()
                .learnerId(learner.getId()).learnerName(learner.getFullName()).courseName("Two Wheeler Course")
                .requestedAt(Instant.now()).offeredCourseCode("CAR_LEARNER").offeredCourseName("Car Learner Course")
                .offerStatus(ReviewOfferStatus.OFFERED).build());

        auth("LEARNER", "rev@example.test");
        ReviewResponse submitted = reviewService.submitMyReview(review.getId(),
                new SubmitReviewRequest(5, "Great!", ReviewOfferStatus.ACCEPTED));
        assertThat(submitted.offerStatus()).isEqualTo(ReviewOfferStatus.ACCEPTED);

        // L22: created one enquiry and one staff notification
        assertThat(enquiryRepository.findAll()).hasSize(1);
        Integer staffNotifs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'NEXT_COURSE_OFFER_ACCEPTED'",
                Integer.class);
        assertThat(staffNotifs).isEqualTo(1);

        // Editing within 24h allowed, does NOT duplicate enquiry
        reviewService.submitMyReview(review.getId(),
                new SubmitReviewRequest(4, "Updated", ReviewOfferStatus.ACCEPTED));
        assertThat(enquiryRepository.findAll()).hasSize(1);

        // L36: simulate submission older than 24h -> 409
        Review entity = reviewRepository.findById(review.getId()).orElseThrow();
        entity.setSubmittedAt(Instant.now().minus(25, ChronoUnit.HOURS));
        reviewRepository.save(entity);
        assertThatThrownBy(() -> reviewService.submitMyReview(review.getId(),
                new SubmitReviewRequest(3, "Too late", null)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void l31_l35_enquiryPartialPatchAndReopen() {
        auth("STAFF", "staff@example.test");
        EnquiryDetailResponse enq = enquiryService.create(new CreateEnquiryRequest(
                "Meera Shah", "9876505555", "meera@example.test", null, null, null, null,
                EnquirySource.CALL, VehicleType.CAR, "CAR_LEARNER",
                false, null, null, null, false, null, null, null, null,
                false, false, Instant.now().plus(1, ChronoUnit.DAYS), null
        ));

        // L35: partial PATCH updates only assignedToEmail
        EnquiryDetailResponse patched = enquiryService.update(enq.id(), new UpdateEnquiryRequest(
                null, null, null, null, null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, "owner@example.test", enq.version()));
        assertThat(patched.fullName()).isEqualTo("Meera Shah");
        assertThat(patched.assignedToEmail()).isEqualTo("owner@example.test");

        // Mark lost then reopen (L31)
        enquiryService.markLost(enq.id(), new MarkEnquiryLostRequest("Busy this month"));
        Instant followUp = Instant.now().plus(10, ChronoUnit.DAYS);
        EnquiryDetailResponse reopened = enquiryService.reopen(enq.id(), new ReopenEnquiryRequest(followUp));
        assertThat(reopened.status()).isEqualTo(EnquiryStatus.CONTACTED);
        assertThat(reopened.lostReason()).isNull();
        assertThat(reopened.nextFollowUpAt()).isEqualTo(followUp);
    }
}
