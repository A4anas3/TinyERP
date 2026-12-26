package com.firstgear.learner;

import com.firstgear.learner.dto.request.AddDocumentRequest;
import com.firstgear.learner.dto.request.BookRtoTestRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.request.RecordTestResultRequest;
import com.firstgear.learner.dto.request.RejectDocumentRequest;
import com.firstgear.learner.dto.request.SignFormRequest;
import com.firstgear.learner.dto.request.UpdateLicenceCaseRequest;
import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentFormResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.MyLearnerResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.service.EnrolmentService;
import com.firstgear.learner.service.LearnerDocumentService;
import com.firstgear.learner.service.LearnerService;
import com.firstgear.learner.service.LicenceCaseService;
import com.firstgear.learner.service.LicenceReminderJob;
import com.firstgear.learner.service.RtoTestService;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LearnerWaitingFixesTest extends IntegrationTestBase {

    // Minimal valid 1x1 PNG bytes
    private static final String TINY_PNG_B64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

    @Autowired private LearnerRepository learnerRepository;
    @Autowired private LicenceCaseRepository licenceCaseRepository;
    @Autowired private EnrolmentService enrolmentService;
    @Autowired private LearnerDocumentService documentService;
    @Autowired private LearnerService learnerService;
    @Autowired private LicenceCaseService licenceCaseService;
    @Autowired private RtoTestService rtoTestService;
    @Autowired private LicenceReminderJob licenceReminderJob;
    @Autowired private FileStorageService fileStorageService;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(String role, String email) {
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

    private Learner createLearner(String email) {
        return learnerRepository.save(Learner.builder()
                .learnerNo("LRN-" + UUID.randomUUID().toString().substring(0, 8))
                .fullName("Test Learner")
                .phone("9876543210")
                .email(email)
                .dateOfBirth(LocalDate.of(2000, 1, 1))
                .status(LearnerStatus.ACTIVE)
                .lessonsTotal(0)
                .lessonsUsed(0)
                .lessonsRemaining(0)
                .feeDue(BigDecimal.ZERO)
                .documentsComplete(false)
                .build());
    }

    @Test
    void l4_refresherCourseAcceptsAnyVehicleType() {
        String vehicleType = jdbcTemplate.queryForObject(
                "SELECT vehicle_type FROM learner.course WHERE code = 'REFRESHER'", String.class);
        assertThat(vehicleType).isEqualTo("ANY");
    }

    @Test
    void l5_l7_sendFormIncludesLinkAndBlankSchoolNameUsesDefault() {
        authenticateAs("STAFF", "staff@example.test");
        Learner learner = createLearner("l5@example.test");

        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        EnrolmentFormLinkResponse link = enrolmentService.sendForm(enr.id());

        String body = jdbcTemplate.queryForObject(
                "SELECT body FROM common.notification WHERE dedupe_key LIKE 'ENROLMENT_FORM:%' LIMIT 1",
                String.class);
        assertThat(body).contains(link.formPath());

        // Clear school_name setting to verify L7 default
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '' WHERE setting_key = 'school_name'");
        String rawToken = link.formPath().substring(link.formPath().lastIndexOf('/') + 1);
        EnrolmentFormResponse form = enrolmentService.getFormByToken(rawToken);
        assertThat(form.schoolName()).isEqualTo("FirstGear Driving School");
    }

    @Test
    void l9_secondCourseRelinksOpenLicenceCase() {
        authenticateAs("STAFF", "staff@example.test");
        Learner learner = createLearner("l9@example.test");

        EnrolmentResponse first = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        EnrolmentFormLinkResponse firstLink = enrolmentService.sendForm(first.id());
        enrolmentService.signForm(
                firstLink.formPath().substring(firstLink.formPath().lastIndexOf('/') + 1),
                new SignFormRequest("Test Learner", TINY_PNG_B64, true),
                "127.0.0.1");

        LicenceCase lcAfterFirst = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR)
                .orElseThrow();
        assertThat(lcAfterFirst.getEnrolmentId()).isEqualTo(first.id());
        assertThat(lcAfterFirst.getHandledBy()).isEqualTo(LicenceHandledBy.LEARNER);

        EnrolmentResponse second = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        EnrolmentFormLinkResponse secondLink = enrolmentService.sendForm(second.id());
        enrolmentService.signForm(
                secondLink.formPath().substring(secondLink.formPath().lastIndexOf('/') + 1),
                new SignFormRequest("Test Learner", TINY_PNG_B64, true),
                "127.0.0.1");

        LicenceCase lcAfterSecond = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR)
                .orElseThrow();
        assertThat(lcAfterSecond.getEnrolmentId()).isEqualTo(second.id());
        assertThat(lcAfterSecond.getHandledBy()).isEqualTo(LicenceHandledBy.SCHOOL);
    }

    @Test
    void l10_missingDocumentsInitialisedAndPhotoFollowsVerification() {
        authenticateAs("STAFF", "staff@example.test");
        Learner learner = createLearner("l10@example.test");

        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LEARNER", VehicleType.CAR, null, BigDecimal.ZERO));
        EnrolmentFormLinkResponse link = enrolmentService.sendForm(enr.id());
        enrolmentService.signForm(
                link.formPath().substring(link.formPath().lastIndexOf('/') + 1),
                new SignFormRequest("Test Learner", TINY_PNG_B64, true),
                "127.0.0.1");

        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR)
                .orElseThrow();
        assertThat(lc.getMissingDocuments()).isNotEmpty();

        String photoPath = fileStorageService.saveInternalBytes(
                "learner-docs", "photo.png", "image/png", Base64.getDecoder().decode(TINY_PNG_B64));
        DocumentResponse doc = documentService.addDocument(learner.getId(),
                new AddDocumentRequest(DocumentType.PHOTO, null, photoPath, "photo.png", "image/png"));
        documentService.verifyDocument(doc.id());

        assertThat(learnerRepository.findById(learner.getId()).orElseThrow().getPhotoPath()).isEqualTo(photoPath);

        documentService.rejectDocument(doc.id(), new RejectDocumentRequest("Blurry photo"));
        assertThat(learnerRepository.findById(learner.getId()).orElseThrow().getPhotoPath()).isNull();
    }

    @Test
    void l12_newLearnerLicenceReopensExpiredCase() {
        authenticateAs("STAFF", "staff@example.test");
        Learner learner = createLearner("l12@example.test");
        LicenceCase lc = licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .vehicleType(VehicleType.CAR)
                .handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.LL_EXPIRED)
                .llIssuedOn(BusinessTime.today().minusMonths(8))
                .llExpiresOn(BusinessTime.today().minusMonths(2))
                .mockReady(false)
                .dlAttempts(0)
                .build());

        LicenceCaseResponse updated = licenceCaseService.update(lc.getId(), new UpdateLicenceCaseRequest(
                null, null, null, "MH12-NEW-001", BusinessTime.today().minusDays(2),
                null, null, null, "Renewed LL", lc.getVersion()));

        assertThat(updated.stage()).isEqualTo(LicenceStage.LL_ISSUED);
    }

    @Test
    void l15_l19_l21_l26_e5_rtoTestGuardsAndMyLearnerDto() {
        authenticateAs("STAFF", "staff@example.test");
        Learner learner = createLearner("rto@example.test");

        EnrolmentResponse enr = enrolmentService.create(new CreateEnrolmentRequest(
                learner.getId(), "CAR_LICENCE", VehicleType.CAR, null, BigDecimal.ZERO));
        EnrolmentFormLinkResponse link = enrolmentService.sendForm(enr.id());
        enrolmentService.signForm(
                link.formPath().substring(link.formPath().lastIndexOf('/') + 1),
                new SignFormRequest("Test Learner", TINY_PNG_B64, true),
                "127.0.0.1");

        LicenceCase lc = licenceCaseRepository.findByLearnerIdAndVehicleType(learner.getId(), VehicleType.CAR)
                .orElseThrow();
        lc.setStage(LicenceStage.LL_ISSUED);
        lc.setLlIssuedOn(BusinessTime.today().minusDays(40));
        lc.setDlEligibleOn(BusinessTime.today().minusDays(10));
        lc.setLlExpiresOn(BusinessTime.today().plusMonths(4));
        lc = licenceCaseRepository.save(lc);

        Instant slot1 = Instant.now().plus(3, ChronoUnit.DAYS);
        // E5: StubTrainingApi returns held=false without throwing; RTO test is still saved with a warning
        RtoTestResponse first = rtoTestService.bookTest(lc.getId(),
                new BookRtoTestRequest(RtoTestType.DRIVING, slot1, "Pune RTO", "REF-1"));
        assertThat(first.attemptNo()).isEqualTo(1);
        assertThat(first.warning()).contains("test-day car could not be held");

        final UUID caseId = lc.getId();
        // L15: Cannot book a second open driving test
        assertThatThrownBy(() -> rtoTestService.bookTest(caseId,
                new BookRtoTestRequest(RtoTestType.DRIVING, slot1.plus(1, ChronoUnit.DAYS), "Pune RTO", "REF-2")))
                .isInstanceOf(ConflictException.class);

        // Cancel first test
        rtoTestService.recordResult(first.id(), new RecordTestResultRequest(RtoTestStatus.CANCELLED, "Secret staff note"));

        // L19: Cannot record result a second time
        assertThatThrownBy(() -> rtoTestService.recordResult(first.id(),
                new RecordTestResultRequest(RtoTestStatus.FAILED, "Double record")))
                .isInstanceOf(ConflictException.class);

        // L21: Cancelled test does not count as an attempt
        RtoTestResponse second = rtoTestService.bookTest(lc.getId(),
                new BookRtoTestRequest(RtoTestType.DRIVING, slot1.plus(2, ChronoUnit.DAYS), "Pune RTO", "REF-3"));
        assertThat(second.attemptNo()).isEqualTo(1);

        // L26: Learner's MyLearnerResponse uses MyRtoTestResponse without resultNote/recordedByEmail/testLessonId
        authenticateAs("LEARNER", "rto@example.test");
        MyLearnerResponse me = learnerService.getMyLearner();
        assertThat(me.rtoTests()).hasSize(2);
        assertThat(me.rtoTests().get(0).getClass().getSimpleName()).isEqualTo("MyRtoTestResponse");
    }

    @Test
    void m10_licenceReminderJobSendsFeeReminderBeforeTest() {
        Learner owes = createLearner("owes@example.test");
        owes.setFeeDue(new BigDecimal("2500.00"));
        owes = learnerRepository.save(owes);

        Learner paid = createLearner("paid@example.test");
        paid.setFeeDue(BigDecimal.ZERO);
        paid = learnerRepository.save(paid);

        Instant testSoon = Instant.now().plus(3, ChronoUnit.DAYS);
        licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(owes.getId())
                .learnerName(owes.getFullName())
                .learnerPhone(owes.getPhone())
                .vehicleType(VehicleType.CAR)
                .handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.DL_TEST_BOOKED)
                .dlTestAt(testSoon)
                .mockReady(true)
                .dlAttempts(0)
                .build());
        licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(paid.getId())
                .learnerName(paid.getFullName())
                .learnerPhone(paid.getPhone())
                .vehicleType(VehicleType.CAR)
                .handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.DL_TEST_BOOKED)
                .dlTestAt(testSoon)
                .mockReady(true)
                .dlAttempts(0)
                .build());

        licenceReminderJob.runDaily();

        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'TEST_FEE_DUE_REMINDER'",
                Integer.class);
        assertThat(count).isEqualTo(1);
    }
}
