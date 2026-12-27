package com.firstgear.training.schedule;

import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.support.TestTokens;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.training.schedule.dto.request.AddLeaveRequest;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.LeaveType;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.job.DayBeforeJob;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.BookingTx;
import com.firstgear.training.schedule.service.LeaveService;
import com.firstgear.training.schedule.service.PackageService;
import com.firstgear.training.schedule.service.ReassignmentService;
import com.firstgear.training.schedule.service.VehicleCopyService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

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

class TrainingReassignmentAndApiTest extends IntegrationTestBase {

    @Autowired private VehicleCopyService vehicleCopyService;
    @Autowired private PackageService packageService;
    @Autowired private BookingTx bookingTx;
    @Autowired private LeaveService leaveService;
    @Autowired private ReassignmentService reassignmentService;
    @Autowired private TrainingApi trainingApi;
    @Autowired private LessonRepository lessonRepository;
    @Autowired private LessonPackageRepository packageRepository;
    @Autowired private DayBeforeJob dayBeforeJob;

    private final LocalDate tomorrow = BusinessTime.today().plusDays(1);

    @Test
    void staffPlanAndBreakdownReturnCommittedReplacement() throws Exception {
        LocalDate date = tomorrow.plusDays(tomorrow.getDayOfWeek().getValue() == 7 ? 1 : 0);
        TrainingTestFixtures.createInstructorWithShiftAndRate(jdbcTemplate, "INS-01", "Raj",
                "raj@test.local", InstructorGender.MALE, true, false, BigDecimal.TEN, date.minusDays(2));
        UUID woman = TrainingTestFixtures.createInstructorWithShiftAndRate(jdbcTemplate, "INS-02", "Anjali",
                "anjali@test.local", InstructorGender.FEMALE, true, false, BigDecimal.TEN, date.minusDays(2));
        UUID car = UUID.fromString("10000000-0000-0000-0000-000000000007");
        vehicleCopyService.onVehicleSaved(new VehicleSaved(car, "CAR-07", "MH12FG1007", "CAR",
                "Tata", "Tiago", "PETROL", "MANUAL", true, "AVAILABLE", Instant.now()));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "SPARE", "MH12AA0099", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Sneha", "9911000011", "sneha@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, date.plusMonths(5), null, null, null, false);
        String staff = TestTokens.bearer("STAFF", "staff@example.test");
        mockMvc.perform(post("/api/v1/lesson-plans/preview").header("Authorization", staff)
                .contentType("application/json").content("""
                    {"packageId":"%s","startOn":"%s","daysOfWeek":[1,2,3,4,5,6],
                     "preferredTime":"07:00","count":1,"womanOnly":true}
                    """.formatted(pkg, date)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.days[0].instructorId").value(woman.toString()));
        Instant slot = BusinessTime.toInstant(date, LocalTime.of(7, 0));
        Lesson lesson = bookingTx.bookLesson(pkg, slot, woman, car, false, true, null,
                BookedVia.STAFF, "staff@example.test", true).lesson();
        mockMvc.perform(post("/api/v1/breakdowns").header("Authorization", staff)
                .contentType("application/json").content("""
                    {"vehicleId":"%s","problem":"Engine will not start","blockedUntil":"%s"}
                    """.formatted(car, slot.plus(Duration.ofHours(1)))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.lessonsAffected").value(1))
                .andExpect(jsonPath("$.lessonsMoved").value(1)).andExpect(jsonPath("$.lessonsPending").value(0));
        Lesson moved = lessonRepository.findById(lesson.getId()).orElseThrow();
        assertThat(moved.getStatus()).isEqualTo(LessonStatus.BOOKED);
        assertThat(moved.getVehicleId()).isNotNull().isNotEqualTo(car);
        assertThat(moved.getInstructorId()).isEqualTo(woman);
        assertThat(moved.getFromAt()).isEqualTo(slot);
    }

    // Test 10 & 23: breakdown moves lessons; ending breakdown does NOT clear insurance block
    @Test
    void test10_23_breakdownMovesLessonsAndMultipleBlocksStayActive() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID car1 = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID car2 = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-02", "MH12AA0002", "CAR", true, "AVAILABLE");

        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Rider", "9911000011", "r@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Lesson l = bookingTx.bookLesson(pkgId, slot, null, car1, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        // Breakdown + expired insurance on car1
        UUID brkId = UUID.randomUUID();
        vehicleCopyService.onVehicleUnavailable(new VehicleUnavailable(
                car1, "CAR-01", "BREAKDOWN:" + brkId, "Won't start", slot.minus(Duration.ofHours(1)), slot.plus(Duration.ofHours(2))));
        vehicleCopyService.onVehicleUnavailable(new VehicleUnavailable(
                car1, "CAR-01", "INSURANCE:" + car1, "Expired insurance", slot.minus(Duration.ofHours(2)), null));

        // Manually invoke reassignment (Test class runs without HTTP transaction commit boundary)
        reassignmentService.reassignOne(l.getId(), true, "BREAKDOWN:" + brkId, "Won't start");
        Lesson moved = lessonRepository.findById(l.getId()).orElseThrow();
        assertThat(moved.getStatus()).isEqualTo(LessonStatus.BOOKED);
        assertThat(moved.getVehicleId()).isEqualTo(car2);

        // Ending breakdown leaves insurance block active
        vehicleCopyService.onVehicleAvailableAgain(new VehicleAvailableAgain(car1, "CAR-01", "BREAKDOWN:" + brkId, Instant.now()));
        Integer activeBlocks = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.vehicle_block WHERE vehicle_id = ? AND removed_at IS NULL",
                Integer.class, car1);
        assertThat(activeBlocks).isEqualTo(1);
    }

    // Test 11: reserveTestCar never throws; 6 parallel calls with 1 car succeed cleanly without poisoning
    @Test
    void test11_reserveTestCarNeverThrowsUnderConcurrency() throws Exception {
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        Instant testSlot = BusinessTime.toInstant(tomorrow, LocalTime.of(11, 0));

        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch latch = new CountDownLatch(1);
        AtomicInteger held = new AtomicInteger();
        AtomicInteger notHeld = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            int idx = i;
            futures.add(pool.submit(() -> {
                latch.await();
                var res = trainingApi.reserveTestCar(new TrainingApi.ReserveTestCarCommand(
                        UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                        "TestLearner " + idx, "CAR", testSlot, "Pune RTO"));
                if (res.held()) {
                    held.incrementAndGet();
                } else {
                    notHeld.incrementAndGet();
                }
                return null;
            }));
        }
        latch.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        assertThat(held.get()).isEqualTo(1);
        assertThat(notHeld.get()).isEqualTo(5);
    }

    // Test 21: usual car has normal lesson at test time -> displaces normal lesson to other car and holds usual car!
    @Test
    void test21_reserveTestCarDisplacesNormalLessonFromUsualCar() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID usualCar = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID backupCar = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-02", "MH12AA0002", "CAR", true, "AVAILABLE");

        UUID testLearnerPkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "TestDay", "9911000021", "td@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        UUID otherPkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Other", "9911000022", "ot@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        jdbcTemplate.update("UPDATE training.lesson_package SET usual_vehicle_id = ?, usual_vehicle_code = 'CAR-01' WHERE id = ?",
                usualCar, testLearnerPkg);
        UUID testLearnerId = packageRepository.findById(testLearnerPkg).orElseThrow().getLearnerId();

        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Lesson normal = bookingTx.bookLesson(otherPkg, slot, null, usualCar, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        var res = trainingApi.reserveTestCar(new TrainingApi.ReserveTestCarCommand(
                UUID.randomUUID(), UUID.randomUUID(), testLearnerId, "TestDay", "CAR", slot, "Pune RTO"));

        assertThat(res.held()).isTrue();
        assertThat(res.vehicleId()).isEqualTo(usualCar);
        assertThat(lessonRepository.findById(normal.getId()).orElseThrow().getVehicleId()).isEqualTo(backupCar);
    }

    // Test 22: sick instructor moves lesson to free instructor at the same time
    @Test
    void test22_sickInstructorMovesLessonSameTime() {
        UUID ins1 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID ins2 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-02", "Suresh", "suresh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");

        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "SickTest", "9911000023", "st@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Lesson booked = bookingTx.bookLesson(pkgId, slot, ins1, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        var leave = leaveService.addLeave(ins1, new AddLeaveRequest(
                LeaveType.SICK, slot.minus(Duration.ofHours(1)), slot.plus(Duration.ofHours(2)), "Fever"));
        reassignmentService.reassignOne(booked.getId(), false, "LEAVE:" + leave.id(), "sick");

        Lesson after = lessonRepository.findById(booked.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(LessonStatus.BOOKED);
        assertThat(after.getInstructorId()).isEqualTo(ins2);
        assertThat(after.getFromAt()).isEqualTo(slot);
    }

    // Test 16: day-before reminder sent once, and again after a move
    @Test
    void test16_dayBeforeReminderDedupedAndResentAfterMove() {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Rem", "9911000024", "rem@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Lesson l = bookingTx.bookLesson(pkgId, slot, null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        dayBeforeJob.runForDate(tomorrow);
        dayBeforeJob.runForDate(tomorrow);
        Integer count1 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LESSON_REMINDER' AND ref_id = ? AND channel = 'SMS'",
                Integer.class, l.getId());
        assertThat(count1).isEqualTo(1);

        bookingTx.moveLesson(l.getId(), BusinessTime.toInstant(tomorrow, LocalTime.of(12, 0)),
                null, null, false, false, "Time change", true, l.getVersion(), BookedVia.STAFF, "staff@firstgear.test", true, false);
        dayBeforeJob.runForDate(tomorrow);
        Integer count2 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LESSON_REMINDER' AND ref_id = ? AND channel = 'SMS'",
                Integer.class, l.getId());
        assertThat(count2).isEqualTo(2);
    }

    @Test
    void bookTrialRespectsSelectedInstructorAndRejectsUnavailableChoice() {
        UUID ins1 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        UUID ins2 = TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-02", "Meera", "meera@firstgear.test",
                InstructorGender.FEMALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID car2 = TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-02", "MH12AA0002", "CAR", true, "AVAILABLE");

        Instant slot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        UUID enquiry1 = UUID.randomUUID();
        var booked = trainingApi.bookTrial(new TrainingApi.BookTrialCommand(
                enquiry1, "Asha", "9911000091", "CAR", slot, false, false, null, ins2, car2));
        assertThat(booked.instructorName()).isEqualTo("Meera");
        Lesson saved = lessonRepository.findById(booked.trialLessonId()).orElseThrow();
        assertThat(saved.getInstructorId()).isEqualTo(ins2);
        assertThat(saved.getVehicleId()).isEqualTo(car2);

        // Requesting Meera again at the exact same slot must fail instead of silently picking Ramesh.
        UUID enquiry2 = UUID.randomUUID();
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                trainingApi.bookTrial(new TrainingApi.BookTrialCommand(
                        enquiry2, "Priya", "9911000092", "CAR", slot, false, false, null, ins2, null)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Selected instructor");

        // Requesting a male instructor when wantsWomanInstructor=true must also fail cleanly.
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                trainingApi.bookTrial(new TrainingApi.BookTrialCommand(
                        enquiry2, "Priya", "9911000092", "CAR", slot, true, false, null, ins1, null)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Selected instructor");
    }
}
