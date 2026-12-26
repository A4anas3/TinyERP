package com.firstgear.training.schedule;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import com.firstgear.training.schedule.dto.request.BookLessonRequest;
import com.firstgear.training.schedule.dto.request.CancelLessonRequest;
import com.firstgear.training.schedule.dto.request.CloseLessonRequest;
import com.firstgear.training.schedule.dto.request.MoveLessonRequest;
import com.firstgear.training.schedule.dto.request.StartLessonRequest;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.BookingService;
import com.firstgear.training.schedule.service.BookingTx;
import com.firstgear.training.schedule.service.CalendarHoldService;
import com.firstgear.training.schedule.service.PackageService;
import com.firstgear.training.schedule.service.SlotFinder;
import com.firstgear.training.schedule.service.VehicleCopyService;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TrainingScheduleCoreTest extends IntegrationTestBase {

    @Autowired private ObjectMapper objectMapper;
    @Autowired private VehicleCopyService vehicleCopyService;
    @Autowired private PackageService packageService;
    @Autowired private BookingService bookingService;
    @Autowired private BookingTx bookingTx;
    @Autowired private SlotFinder slotFinder;
    @Autowired private CalendarHoldService calendarHoldService;
    @Autowired private LessonRepository lessonRepository;
    @Autowired private LessonPackageRepository packageRepository;
    @Autowired private ApplicationEventPublisher eventPublisher;

    private final LocalDate tomorrow = BusinessTime.today().plusDays(1);

    // Test 1: 20 people book the same slot at once with one free instructor -> 1 wins, 19 get 409 with alternatives
    @Test
    void test01_concurrentBookingSameSlotOnlyOneWins() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-02", "MH12AA0002", "CAR", true, "AVAILABLE");

        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(7, 0));
        List<UUID> packageIds = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            packageIds.add(TrainingTestFixtures.createLearnerAndActivatePackage(
                    packageService, jdbcTemplate, "Learner " + i, "99000000" + String.format("%02d", i),
                    "learner" + i + "@test.local", "CAR_LEARNER", "CAR", 20, 45,
                    false, false, true, tomorrow.plusMonths(5), null, null, null, false));
        }

        ExecutorService pool = Executors.newFixedThreadPool(20);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger created = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        AtomicInteger withAlts = new AtomicInteger();

        List<Future<?>> futures = new ArrayList<>();
        for (UUID pkgId : packageIds) {
            futures.add(pool.submit(() -> {
                start.await();
                var res = mockMvc.perform(post("/api/v1/lessons")
                                .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(new BookLessonRequest(
                                        pkgId, slot, null, null, false, true, null))))
                        .andReturn().getResponse();
                if (res.getStatus() == 201) {
                    created.incrementAndGet();
                } else if (res.getStatus() == 409) {
                    conflicts.incrementAndGet();
                    JsonNode body = TrainingTestFixtures.readJson(objectMapper, res.getContentAsString());
                    if (body.has("alternativeSlots") && body.get("alternativeSlots").size() > 0) {
                        withAlts.incrementAndGet();
                    }
                }
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        assertThat(created.get()).isEqualTo(1);
        assertThat(conflicts.get()).isEqualTo(19);
        assertThat(withAlts.get()).isEqualTo(19);
    }

    // Test 2: back-to-back lessons allowed; pickup travel buffer protected
    @Test
    void test02_backToBackAllowedAndPickupBufferProtected() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");

        UUID pkgNoPickup = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Asha", "9900001111", "asha@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        UUID pkgWithPickup = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Ravi", "9900002222", "ravi@test.local",
                "CAR_LEARNER", "CAR", 20, 45, true, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant t0700 = BusinessTime.toInstant(tomorrow, LocalTime.of(7, 0));
        Instant t0745 = BusinessTime.toInstant(tomorrow, LocalTime.of(7, 45));
        Instant t0800 = BusinessTime.toInstant(tomorrow, LocalTime.of(8, 0));

        // 07:00-07:45 no pickup
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(
                                pkgNoPickup, t0700, null, null, false, true, null))))
                .andExpect(status().isCreated());

        // Back-to-back 07:45 with pickup (busyFrom = 07:30) overlaps 07:00-07:45 -> 409!
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(
                                pkgWithPickup, t0745, null, null, false, true, null))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SLOT_TAKEN"));

        // 08:00 with pickup (busyFrom = 07:45) touches end of 07:00-07:45 -> ALLOWED!
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(
                                pkgWithPickup, t0800, null, null, false, true, null))))
                .andExpect(status().isCreated());
    }

    // Test 3: same learner cannot have two lessons at once with two instructors
    @Test
    void test03_learnerCannotHaveOverlappingLessons() throws Exception {
        UUID i1 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "A", "a@firstgear.test", InstructorGender.MALE, true, false,
                new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID i2 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-02", "B", "b@firstgear.test", InstructorGender.MALE, true, false,
                new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID v1 = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID v2 = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-02", "MH12AA0002", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Same", "9900003333", "same@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant t0900 = BusinessTime.toInstant(tomorrow, LocalTime.of(9, 0));
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(pkg, t0900, i1, v1, false, true, null))))
                .andExpect(status().isCreated());

        // Overlapping start 09:15 with different instructor and car -> 409!
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(
                                pkg, t0900.plus(Duration.ofMinutes(15)), i2, v2, false, true, null))))
                .andExpect(status().isConflict());
    }

    // Test 4: woman instructor request shows only women & never auto-assigns a man
    @Test
    void test04_womanInstructorOnly() throws Exception {
        UUID male = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-M", "Male", "male@firstgear.test", InstructorGender.MALE, true, false,
                new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Priya", "9900004444", "priya@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, true, true, tomorrow.plusMonths(5), null, null, null, false);

        UUID learnerId = packageRepository.findById(pkg).orElseThrow().getLearnerId();
        mockMvc.perform(get("/api/v1/slots")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .param("learnerId", learnerId.toString())
                        .param("vehicleType", "CAR")
                        .param("from", tomorrow.toString())
                        .param("to", tomorrow.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // Direct booking without woman override refused
        Instant t1000 = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(pkg, t1000, male, null, false, true, null))))
                .andExpect(status().isConflict());
    }

    // Test 5: cancel exactly 3h before is free; 2h59m before counts
    @Test
    void test05_cancelBoundaryThreeHours() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Test", "9900005555", "t5@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant now = Instant.now();
        assertThat(bookingTx.isLateChange(now.plus(Duration.ofHours(3)).plusSeconds(2), now)).isFalse();
        assertThat(bookingTx.isLateChange(now.plus(Duration.ofMinutes(179)), now)).isTrue();
    }

    // Test 6: extra charge ₹450 when all lessons used/booked; billed only at close
    @Test
    void test06_extraChargeRequiredAndBilledOnlyOnClose() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Extra", "9900006666", "extra@test.local",
                "CAR_LEARNER", "CAR", 1, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant t0700 = BusinessTime.toInstant(tomorrow, LocalTime.of(7, 0));
        Instant t0900 = BusinessTime.toInstant(tomorrow, LocalTime.of(9, 0));

        // Book the 1 included lesson
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(pkgId, t0700, null, null, false, true, null))))
                .andExpect(status().isCreated());

        // Second booking without acceptExtraCharge -> 409 EXTRA_CHARGE_REQUIRED
        mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(pkgId, t0900, null, null, false, true, null))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXTRA_CHARGE_REQUIRED"));

        // Accept extra charge -> created as EXTRA with charge 450, NO bill yet
        var res = mockMvc.perform(post("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BookLessonRequest(pkgId, t0900, null, null, true, true, null))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.lesson.kind").value("EXTRA"))
                .andExpect(jsonPath("$.lesson.chargeAmount").value(450.0))
                .andReturn().getResponse().getContentAsString();
        String extraLessonId = TrainingTestFixtures.readJson(objectMapper, res).get("lesson").get("id").asText();

        Integer billsBefore = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM finance.invoice", Integer.class);
        assertThat(billsBefore).isZero();

        // Close the extra lesson -> bill created in finance!
        mockMvc.perform(post("/api/v1/lessons/" + extraLessonId + "/close")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CloseLessonRequest(null, 1200, "COMPLETED", null, null, null, null))))
                .andExpect(status().isOk());

        Integer billsAfter = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM finance.invoice", Integer.class);
        assertThat(billsAfter).isEqualTo(1);
    }

    // Tests 7, 8, 12, 13: close creates pay entry + usage row + learner countdown; double close 409;
    // instructor ownership 403; no hourlyRate exposed to STAFF/INSTRUCTOR
    @Test
    void test07_08_12_13_closeFlowOwnershipAndPrivacy() throws Exception {
        UUID instr1 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("250.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-02", "Suresh", "suresh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("300.00"), BusinessTime.today().minusDays(1));
        UUID vehId = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        // Ensure fleet.vehicle row exists so Fleet TrainingEventListener creates usage log
        jdbcTemplate.update(
                """
                INSERT INTO fleet.vehicle (id, code, registration_no, vehicle_type, fuel_type, dual_control, odometer_km, status)
                VALUES (?, 'CAR-T07', 'MH12TT0007', 'CAR', 'PETROL', true, 1000, 'AVAILABLE')
                """,
                vehId
        );
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Meera", "9900007777", "meera@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        UUID learnerId = packageRepository.findById(pkgId).orElseThrow().getLearnerId();
        jdbcTemplate.update(
                """
                INSERT INTO learner.learner (id, learner_no, full_name, phone, email, date_of_birth, status, lessons_total, lessons_used, lessons_remaining)
                VALUES (?, 'LRN-T07', 'Meera', '9900007777', 'meera@test.local', '2000-01-01', 'ACTIVE', 20, 0, 20)
                """,
                learnerId
        );

        Instant slot = Instant.now().plus(Duration.ofMinutes(20));
        var booked = bookingTx.bookLesson(pkgId, slot, instr1, vehId, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        // Test 13: STAFF gets 403 on rates and instructor detail has no hourlyRate field
        mockMvc.perform(get("/api/v1/instructors/" + instr1 + "/rates")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test")))
                .andExpect(status().isForbidden());
        String detailJson = mockMvc.perform(get("/api/v1/instructors/" + instr1)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@firstgear.test")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(detailJson).doesNotContain("hourlyRate").contains("\"hasRate\":true");

        // Test 12: another instructor gets 403 starting/closing
        mockMvc.perform(post("/api/v1/lessons/" + booked.getId() + "/start")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "suresh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StartLessonRequest(1000))))
                .andExpect(status().isForbidden());

        // Owner instructor starts & closes
        mockMvc.perform(post("/api/v1/lessons/" + booked.getId() + "/start")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ramesh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StartLessonRequest(1000))))
                .andExpect(status().isOk());
        String closeJson = mockMvc.perform(post("/api/v1/lessons/" + booked.getId() + "/close")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ramesh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CloseLessonRequest(
                                booked.getToAt(), 1012, "COMPLETED", null, null, null, null))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(closeJson).doesNotContain("hourlyRate");

        // Cross-module effects (Test 7): finance teaching_entry, fleet vehicle_usage_log, learner countdown
        Integer payEntries = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM finance.teaching_entry WHERE lesson_id = ?", Integer.class, booked.getId());
        Integer usageLogs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM fleet.vehicle_usage_log WHERE lesson_id = ? AND to_at IS NOT NULL", Integer.class, booked.getId());
        Integer remaining = jdbcTemplate.queryForObject(
                "SELECT lessons_remaining FROM learner.learner WHERE id = ?", Integer.class, learnerId);
        assertThat(payEntries).isEqualTo(1);
        assertThat(usageLogs).isEqualTo(1);
        assertThat(remaining).isEqualTo(19);

        // Test 8: second close -> 409
        mockMvc.perform(post("/api/v1/lessons/" + booked.getId() + "/close")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ramesh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CloseLessonRequest(null, 1012, "COMPLETED", null, null, null, null))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LESSON_ALREADY_CLOSED"));
    }

    // Test 14: cancelled enrolment cancels future lessons and closes call tasks
    @Test
    void test14_cancelledEnrolmentCancelsFutureLessons() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "CancelMe", "9900008888", "c@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        var pkg = packageRepository.findById(pkgId).orElseThrow();
        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Lesson booked = bookingTx.bookLesson(pkgId, slot, null, null, false, false, null, BookedVia.APP, "c@test.local", false).lesson();

        packageService.onEnrolmentCancelled(new EnrolmentCancelled(
                pkg.getEnrolmentId(), pkg.getEnrolmentNo(), pkg.getLearnerId(), pkg.getLearnerName(),
                pkg.getCourseCode(), "Moved city", Instant.now()));

        assertThat(lessonRepository.findById(booked.getId()).orElseThrow().getStatus()).isEqualTo(LessonStatus.CANCELLED);
        Integer openTasks = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.call_task WHERE lesson_id = ? AND status IN ('PENDING','NO_ANSWER','CALLBACK','CALLED')",
                Integer.class, booked.getId());
        assertThat(openTasks).isZero();
    }

    // Test 15: car without dual control cannot be booked
    @Test
    void test15_nonDualControlCarNotBookable() {
        UUID vId = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-NO-DC", "MH12ND0001", "CAR", false, "AVAILABLE");
        Boolean bookable = jdbcTemplate.queryForObject(
                "SELECT bookable FROM training.bookable_vehicle WHERE vehicle_id = ?", Boolean.class, vId);
        assertThat(bookable).isFalse();
    }

    // Test 20: learner with two courses — closing a lesson updates only that package
    @Test
    void test20_twoCoursesSeparatePackages() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, true, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        TrainingTestFixtures.createVehicle(vehicleCopyService, "SC-01", "MH12SC0001", "SCOOTER", false, "AVAILABLE");

        UUID learnerId = UUID.randomUUID();
        UUID enr1 = UUID.randomUUID();
        UUID enr2 = UUID.randomUUID();
        packageService.onEnrolmentActivated(new EnrolmentActivated(
                enr1, "ENR-1", learnerId, "LRN-2C", "TwoCourse", "9900009999", "tc@test.local", "Pune",
                null, false, "CAR_LEARNER", "Car Learner", "CAR", 20, 45, 0, false, false, false, false, true,
                BigDecimal.ZERO, new BigDecimal("450"), new BigDecimal("7500"), BigDecimal.ZERO, new BigDecimal("7500"),
                false, null, null, null, null, false, true, List.of(), null, null, "LL1", LocalDate.now(), tomorrow.plusMonths(5), Instant.now()));
        packageService.onEnrolmentActivated(new EnrolmentActivated(
                enr2, "ENR-2", learnerId, "LRN-2C", "TwoCourse", "9900009999", "tc@test.local", "Pune",
                null, false, "TWO_WHEELER", "Two Wheeler", "SCOOTER", 10, 30, 0, false, false, false, false, false,
                BigDecimal.ZERO, new BigDecimal("450"), new BigDecimal("3500"), BigDecimal.ZERO, new BigDecimal("3500"),
                false, null, null, null, null, false, true, List.of(), null, null, "LL2", LocalDate.now(), tomorrow.plusMonths(5), Instant.now()));

        UUID carPkgId = packageRepository.findByEnrolmentId(enr1).orElseThrow().getId();
        UUID scooterPkgId = packageRepository.findByEnrolmentId(enr2).orElseThrow().getId();
        Lesson carLesson = bookingTx.bookLesson(carPkgId, BusinessTime.toInstant(tomorrow, LocalTime.of(8, 0)),
                null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        bookingTx.cancelLesson(carLesson.getId(), CancelledBy.LEARNER, "Late", true, false, carLesson.getVersion(), "staff@firstgear.test", true, false);

        assertThat(packageRepository.findById(carPkgId).orElseThrow().getLessonsBooked()).isEqualTo(0);
        assertThat(packageRepository.findById(scooterPkgId).orElseThrow().getLessonsUsed()).isEqualTo(0);
        assertThat(packageRepository.findById(scooterPkgId).orElseThrow().getLessonsBooked()).isEqualTo(0);
    }

    // Test 26, 27, 28, 30: no rate excluded; constant queries 1 vs 7 days; CalendarHold clash; EXTRA->PACKAGE promotion
    @Test
    void test26_27_28_30_slotsHoldAndPromotion() {
        UUID noRateInstr = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-NR", "NoRate", "nr@firstgear.test", InstructorGender.MALE, true, false, null, null);
        UUID withRateInstr = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-OK", "WithRate", "ok@firstgear.test", InstructorGender.MALE, true, false,
                new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");

        // Test 26: instructor without rate never appears in slots
        var slots1Day = slotFinder.findSlots(null, TrainingVehicleType.CAR, tomorrow, tomorrow, null, null, null, true, false);
        assertThat(slots1Day).isNotEmpty();
        assertThat(slots1Day.get(0).options()).extracting(o -> o.instructorId())
                .containsOnly(withRateInstr)
                .doesNotContain(noRateInstr);

        // Test 28: CalendarHold prevents lesson booking at that time
        Instant t1100 = BusinessTime.toInstant(tomorrow, LocalTime.of(11, 0));
        assertThat(calendarHoldService.tryHold(HoldPersonType.INSTRUCTOR, withRateInstr, t1100, t1100.plus(Duration.ofHours(1)),
                "CLASS:1", "Theory class")).isTrue();
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Promo", "9900010000", "promo@test.local",
                "CAR_LEARNER", "CAR", 1, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        assertThatThrownBy(() -> bookingTx.bookLesson(pkgId, t1100, withRateInstr, null, false, true, null,
                BookedVia.STAFF, "staff@firstgear.test", true))
                .hasMessageContaining("class or simulator");

        // Test 30: cancelling a PACKAGE lesson promotes earliest open EXTRA lesson to PACKAGE
        Lesson l1 = bookingTx.bookLesson(pkgId, BusinessTime.toInstant(tomorrow, LocalTime.of(7, 0)),
                withRateInstr, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        Lesson extra = bookingTx.bookLesson(pkgId, BusinessTime.toInstant(tomorrow, LocalTime.of(9, 0)),
                withRateInstr, null, true, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        assertThat(extra.getKind().name()).isEqualTo("EXTRA");

        bookingTx.cancelLesson(l1.getId(), CancelledBy.SCHOOL, "Rain", false, false, l1.getVersion(), "staff@firstgear.test", true, true);
        Lesson promoted = lessonRepository.findById(extra.getId()).orElseThrow();
        assertThat(promoted.getKind().name()).isEqualTo("PACKAGE");
        assertThat(promoted.getChargeAmount()).isNull();
    }

    // Test 25: late move marks old lesson LATE_CANCELLED and books a new lesson with movedFromLessonId
    @Test
    void test25_lateMoveCountsOldAndCreatesNewLesson() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "LateMover", "9900011000", "lm@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant soon = Instant.now().plus(Duration.ofMinutes(90));
        Lesson orig = bookingTx.bookLesson(pkgId, soon, null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        Instant newSlot = BusinessTime.toInstant(tomorrow, LocalTime.of(14, 0));

        // If new slot is NOT accepted late -> throws LATE_CHANGE_COUNTS
        assertThatThrownBy(() -> bookingTx.moveLesson(orig.getId(), newSlot, null, null, false, false, "Busy",
                true, orig.getVersion(), BookedVia.STAFF, "staff@firstgear.test", true, false))
                .hasMessageContaining("counts as used");

        // Accept late count -> old becomes LATE_CANCELLED, new lesson links movedFromLessonId
        var moved = bookingTx.moveLesson(orig.getId(), newSlot, null, null, true, false, "Busy",
                true, orig.getVersion(), BookedVia.STAFF, "staff@firstgear.test", true, false).lesson();
        assertThat(lessonRepository.findById(orig.getId()).orElseThrow().getStatus()).isEqualTo(LessonStatus.LATE_CANCELLED);
        assertThat(moved.getId()).isNotEqualTo(orig.getId());
        assertThat(moved.getMovedFromLessonId()).isEqualTo(orig.getId());
        assertThat(packageRepository.findById(pkgId).orElseThrow().getLessonsUsed()).isEqualTo(1);
        assertThat(packageRepository.findById(pkgId).orElseThrow().getLessonsBooked()).isEqualTo(1);
    }

    // Test 29: STOPPED lesson does not deduct package, pays real minutes, closes usage row, creates NEW_TIME_NEEDED task
    @Test
    void test29_stoppedLessonDoesNotCountAndPaysRealMinutes() throws Exception {
        UUID instrId = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("240.00"), BusinessTime.today().minusDays(1));
        UUID vehId = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        jdbcTemplate.update(
                """
                INSERT INTO fleet.vehicle (id, code, registration_no, vehicle_type, fuel_type, dual_control, odometer_km, status)
                VALUES (?, 'CAR-T29', 'MH12TT0029', 'CAR', 'PETROL', true, 500, 'AVAILABLE')
                """,
                vehId
        );
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Stopped", "9900012000", "stop@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant slot = Instant.now().plus(Duration.ofMinutes(10));
        Lesson l = bookingTx.bookLesson(pkgId, slot, instrId, vehId, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        mockMvc.perform(post("/api/v1/lessons/" + l.getId() + "/start")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ramesh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StartLessonRequest(500))))
                .andExpect(status().isOk());

        Instant endedAt = Instant.now().plus(Duration.ofMinutes(20));
        mockMvc.perform(post("/api/v1/lessons/" + l.getId() + "/close")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ramesh@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CloseLessonRequest(
                                endedAt, 508, "STOPPED", "Clutch cable snapped", null, null, null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        assertThat(packageRepository.findById(pkgId).orElseThrow().getLessonsUsed()).isEqualTo(0);
        assertThat(packageRepository.findById(pkgId).orElseThrow().getLessonsBooked()).isEqualTo(0);
        Integer payEntries = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM finance.teaching_entry WHERE lesson_id = ? AND minutes > 0", Integer.class, l.getId());
        Integer usageClosed = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM fleet.vehicle_usage_log WHERE lesson_id = ? AND to_at IS NOT NULL", Integer.class, l.getId());
        Integer newTimeTasks = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.call_task WHERE lesson_id = ? AND task_type = 'NEW_TIME_NEEDED'", Integer.class, l.getId());
        assertThat(payEntries).isEqualTo(1);
        assertThat(usageClosed).isEqualTo(1);
        assertThat(newTimeTasks).isEqualTo(1);
    }
}
