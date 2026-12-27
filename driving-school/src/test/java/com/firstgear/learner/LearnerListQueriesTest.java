package com.firstgear.learner;

import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerDocument;
import com.firstgear.learner.entity.LearnerStatus;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import com.firstgear.learner.entity.VehicleType;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.EnrolmentRepository;
import com.firstgear.learner.repository.LearnerDocumentRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LearnerListQueriesTest extends IntegrationTestBase {

    @Autowired private EnquiryRepository enquiryRepository;
    @Autowired private LearnerRepository learnerRepository;
    @Autowired private EnrolmentRepository enrolmentRepository;
    @Autowired private LicenceCaseRepository licenceCaseRepository;
    @Autowired private RtoTestRepository rtoTestRepository;
    @Autowired private LearnerDocumentRepository documentRepository;
    @Autowired private JdbcTemplate jdbc;

    private String staffBearer() {
        return TestTokens.bearer("STAFF", "staff@example.test");
    }

    private void seedSampleData() {
        Enquiry enq = enquiryRepository.save(Enquiry.builder()
                .enquiryNo("ENQ-1001")
                .fullName("Asha Kulkarni")
                .phone("9876500001")
                .source(EnquirySource.CALL)
                .vehicleType(VehicleType.CAR)
                .courseCode("CAR_LEARNER")
                .courseName("Car Learner Course")
                .status(EnquiryStatus.NEW)
                .nextFollowUpAt(Instant.now().minus(1, ChronoUnit.HOURS))
                .build());

        enquiryRepository.save(Enquiry.builder()
                .enquiryNo("ENQ-1002")
                .fullName("Percent_Literal 100%")
                .phone("9876500002")
                .source(EnquirySource.WALK_IN)
                .vehicleType(VehicleType.SCOOTER)
                .status(EnquiryStatus.CONTACTED)
                .nextFollowUpAt(Instant.now().plus(5, ChronoUnit.DAYS))
                .build());

        Learner learner = learnerRepository.save(Learner.builder()
                .learnerNo("LRN-1001")
                .enquiryId(enq.getId())
                .fullName("Asha Kulkarni")
                .phone("9876500001")
                .email("asha@example.test")
                .dateOfBirth(LocalDate.of(2000, 5, 10))
                .status(LearnerStatus.ACTIVE)
                .currentCourseCode("CAR_LICENCE")
                .currentCourseName("Car Learner + Licence Course")
                .licenceStage("LL_ISSUED")
                .llExpiresOn(BusinessTime.today().plusDays(15))
                .documentsComplete(true)
                .build());

        learnerRepository.save(Learner.builder()
                .learnerNo("LRN-1002")
                .fullName("NoEmail Learner")
                .phone("9876500009")
                .email(null)
                .dateOfBirth(LocalDate.of(1999, 1, 1))
                .status(LearnerStatus.ACTIVE)
                .documentsComplete(false)
                .build());

        enrolmentRepository.save(Enrolment.builder()
                .enrolmentNo("ENR-1001")
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .courseCode("CAR_LICENCE")
                .courseName("Car Learner + Licence Course")
                .vehicleType(VehicleType.CAR)
                .lessonsCount(20)
                .lessonMinutes(45)
                .simulatorSessions(4)
                .includesLicenceHelp(true)
                .includesTestCar(true)
                .licenceServiceAmount(new BigDecimal("3000.00"))
                .extraLessonPrice(new BigDecimal("450.00"))
                .listPrice(new BigDecimal("10500.00"))
                .discountAmount(BigDecimal.ZERO)
                .agreedPrice(new BigDecimal("10500.00"))
                .status(EnrolmentStatus.ACTIVE)
                .build());

        LicenceCase lc = licenceCaseRepository.save(LicenceCase.builder()
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .learnerEmail(learner.getEmail())
                .vehicleType(VehicleType.CAR)
                .handledBy(LicenceHandledBy.SCHOOL)
                .stage(LicenceStage.LL_ISSUED)
                .llIssuedOn(BusinessTime.today().minusDays(45))
                .dlEligibleOn(BusinessTime.today().minusDays(15))
                .llExpiresOn(BusinessTime.today().plusDays(15))
                .build());

        rtoTestRepository.save(RtoTest.builder()
                .licenceCaseId(lc.getId())
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .learnerPhone(learner.getPhone())
                .testType(RtoTestType.DRIVING)
                .attemptNo(1)
                .rtoOffice("Pune RTO")
                .slotAt(Instant.now().plus(2, ChronoUnit.DAYS))
                .status(RtoTestStatus.BOOKED)
                .build());

        documentRepository.save(LearnerDocument.builder()
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .docType(DocumentType.ID_PROOF)
                .filePath("learner-docs/" + UUID.randomUUID() + ".png")
                .fileName("id.png")
                .mimeType("image/png")
                .status(DocumentStatus.UPLOADED)
                .build());
    }

    @Test
    void x1_x2_x6_listEndpointsWorkWithEmptyAndCombinedFilters() throws Exception {
        seedSampleData();

        // X1: GET /enquiries - empty filter first, then single & combined filters
        mockMvc.perform(get("/api/v1/enquiries").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2));

        mockMvc.perform(get("/api/v1/enquiries")
                        .param("status", "NEW")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/enquiries")
                        .param("followUpDue", "true")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/enquiries")
                        .param("q", "asha")
                        .param("status", "NEW")
                        .param("followUpDue", "true")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        // X2: GET /learners - empty filter first, then filters, plus L41 canLogin flag
        mockMvc.perform(get("/api/v1/learners").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2));

        mockMvc.perform(get("/api/v1/learners")
                        .param("q", "NoEmail")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].canLogin").value(false));

        mockMvc.perform(get("/api/v1/learners")
                        .param("status", "ACTIVE")
                        .param("licenceStage", "LL_ISSUED")
                        .param("q", "asha")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].canLogin").value(true));

        // X6: GET /licence-cases - empty filter first, then expiringInDays, then stage + expiringInDays
        mockMvc.perform(get("/api/v1/licence-cases").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/licence-cases")
                        .param("expiringInDays", "30")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/licence-cases")
                        .param("expiringInDays", "5")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        // L31: GET /enrolments & GET /rto-tests
        mockMvc.perform(get("/api/v1/enrolments").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/enrolments")
                        .param("status", "ACTIVE")
                        .param("courseCode", "CAR_LICENCE")
                        .param("q", "asha")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/rto-tests").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(get("/api/v1/rto-tests")
                        .param("status", "BOOKED")
                        .param("testType", "DRIVING")
                        .param("fromDate", BusinessTime.today().toString())
                        .param("toDate", BusinessTime.today().plusDays(7).toString())
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        // Pagination cap (size=100000 -> capped at 100) and wrong sort field -> 400
        mockMvc.perform(get("/api/v1/enquiries")
                        .param("size", "100000")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));

        mockMvc.perform(get("/api/v1/learners")
                        .param("sort", "nonExistentField,asc")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/enrolments")
                        .param("sort", "nonExistentField,asc")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/rto-tests")
                        .param("sort", "nonExistentField,asc")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void bookedTestsComeBeforeEarlierResultsAcrossPages() throws Exception {
        seedSampleData();
        RtoTest booked = rtoTestRepository.findAll().getFirst();
        rtoTestRepository.save(RtoTest.builder()
                .licenceCaseId(booked.getLicenceCaseId())
                .learnerId(booked.getLearnerId())
                .learnerName(booked.getLearnerName())
                .learnerPhone(booked.getLearnerPhone())
                .testType(RtoTestType.LEARNER_LICENCE)
                .attemptNo(1)
                .slotAt(booked.getSlotAt().minus(45, ChronoUnit.DAYS))
                .status(RtoTestStatus.PASSED)
                .build());

        mockMvc.perform(get("/api/v1/rto-tests").param("size", "1")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].status").value("BOOKED"));
        mockMvc.perform(get("/api/v1/rto-tests").param("size", "1").param("page", "1")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].status").value("PASSED"));
    }

    @Test
    void l38_likeWildcardsAreEscapedInSearchAndLists() throws Exception {
        seedSampleData();

        // '%' must NOT match Asha Kulkarni; it matches only "Percent_Literal 100%"
        mockMvc.perform(get("/api/v1/enquiries")
                        .param("q", "%")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].fullName").value("Percent_Literal 100%"));

        mockMvc.perform(get("/api/v1/learners")
                        .param("q", "%")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        mockMvc.perform(get("/api/v1/search")
                        .param("q", "_")
                        .header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Percent_Literal 100%"));
    }

    @Test
    void l17_staffTodayAggregatesActionItems() throws Exception {
        seedSampleData();

        mockMvc.perform(get("/api/v1/staff/today").header(HttpHeaders.AUTHORIZATION, staffBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followUpsDue.length()").value(1))
                .andExpect(jsonPath("$.upcomingTestsIn7Days.length()").value(1))
                .andExpect(jsonPath("$.testsWithoutCar.length()").value(1))
                .andExpect(jsonPath("$.licencesExpiringIn30Days.length()").value(1))
                .andExpect(jsonPath("$.documentsToVerifyCount").value(1))
                .andExpect(jsonPath("$.documentsToVerify.length()").value(1));
    }

    @Test
    void db5_db6_v8IndexesExist() {
        List<String> indexes = jdbc.queryForList(
                "SELECT indexname FROM pg_indexes WHERE schemaname = 'learner'",
                String.class
        );
        assertThat(indexes).contains(
                "idx_enquiry_full_name_lower_trgm",
                "idx_enquiry_phone_trgm",
                "idx_learner_full_name_lower_trgm",
                "idx_learner_phone_trgm",
                "uq_enrolment_open_learner_course",
                "uq_rto_test_open_case_type"
        );
    }
}
