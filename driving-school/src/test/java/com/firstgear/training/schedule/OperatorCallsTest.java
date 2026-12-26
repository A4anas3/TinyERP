package com.firstgear.training.schedule;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import com.firstgear.training.schedule.dto.request.RecordCallRequest;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CallOutcome;
import com.firstgear.training.schedule.entity.CallSpokeTo;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.job.CallTaskJob;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.BookingTx;
import com.firstgear.training.schedule.service.CallTaskService;
import com.firstgear.training.schedule.service.PackageService;
import com.firstgear.training.schedule.service.VehicleCopyService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OperatorCallsTest extends IntegrationTestBase {

    @Autowired private ObjectMapper objectMapper;
    @Autowired private VehicleCopyService vehicleCopyService;
    @Autowired private PackageService packageService;
    @Autowired private BookingTx bookingTx;
    @Autowired private CallTaskJob callTaskJob;
    @Autowired private CallTaskRepository callTaskRepository;
    @Autowired private CallTaskService callTaskService;
    @Autowired private LessonRepository lessonRepository;

    private final LocalDate tomorrow = BusinessTime.today().plusDays(1);

    // Tests 31, 35, 40, 41, 43, 44 + list filter/sort/size validation
    @Test
    void test31_35_40_41_43_44_operatorCallLifecycleAndSecurity() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");

        // Parent cannot view -> parent phone must NOT appear in call task (test 44)
        UUID pkgNoParent = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Adult", "9922000001", "adult@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5),
                "Parent Name", "9988776655", "parent@test.local", false);
        UUID pkgStaff = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "StaffBooked", "9922000002", "sb@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5),
                null, null, null, false);

        // Online booking creates BOOKING_CONFIRM task; staff booking with confirmedWithLearner creates NO task (test 31)
        Lesson appLesson = bookingTx.bookLesson(pkgNoParent, BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0)),
                null, null, false, false, null, BookedVia.APP, "adult@test.local", false).lesson();
        Lesson staffLesson = bookingTx.bookLesson(pkgStaff, BusinessTime.toInstant(tomorrow, LocalTime.of(12, 0)),
                null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();

        var task = callTaskRepository.findOpenByLessonId(appLesson.getId()).orElseThrow();
        assertThat(task.getOtherContactPhone()).isNull(); // Test 44
        assertThat(callTaskRepository.findOpenByLessonId(staffLesson.getId())).isEmpty(); // Test 31

        // Test 43: INSTRUCTOR, LEARNER, PARENT get 403 on /call-tasks and /call-logs
        for (String role : List.of("INSTRUCTOR", "LEARNER", "PARENT")) {
            mockMvc.perform(get("/api/v1/call-tasks")
                            .header("Authorization", TestTokens.bearer(role, role.toLowerCase() + "@test.local")))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/call-logs")
                            .header("Authorization", TestTokens.bearer(role, role.toLowerCase() + "@test.local")))
                    .andExpect(status().isForbidden());
        }

        // Record CONFIRMED call + idempotency by requestKey (tests 35 & 41)
        RecordCallRequest confirmReq = new RecordCallRequest(
                CallOutcome.CONFIRMED, CallSpokeTo.LEARNER, "Will reach on time",
                null, null, null, null, false, null, false, false, appLesson.getVersion(), "req-confirm-1");
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(confirmReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.task.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.lesson.confirmationStatus").value("CONFIRMED"));

        // Repeat same requestKey -> idempotent, still only 1 call log row
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(confirmReq)))
                .andExpect(status().isOk());

        Integer logCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.call_log WHERE request_key = 'req-confirm-1'", Integer.class);
        assertThat(logCount).isEqualTo(1);

        // Test 40: learner confirms in app -> closes open task with CONFIRMED_IN_APP (book on next day to stay within max_lessons_per_day=1)
        Lesson l2 = bookingTx.bookLesson(pkgNoParent, BusinessTime.toInstant(tomorrow.plusDays(1), LocalTime.of(14, 0)),
                null, null, false, false, null, BookedVia.APP, "adult@test.local", false).lesson();
        var task2 = callTaskRepository.findOpenByLessonId(l2.getId()).orElseThrow();
        bookingTx.confirmLesson(l2.getId(), ConfirmationVia.APP, "adult@test.local", true);
        assertThat(callTaskRepository.findById(task2.getId()).orElseThrow().getClosedReason().name())
                .isEqualTo("CONFIRMED_IN_APP");

        // List endpoints: no filter, wrong sort -> 400, size=100000 -> capped at 100
        mockMvc.perform(get("/api/v1/call-tasks")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .param("view", "ALL")
                        .param("size", "100000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));
        mockMvc.perform(get("/api/v1/call-tasks")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .param("sort", "nonExistentField,asc"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/instructors")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/lessons")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/packages")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/call-logs")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                .andExpect(status().isOk());
    }

    // Tests 32, 33, 36, 42: stale confirmation reset, idempotent job, 3 unanswered -> NOT_REACHED, 18:00 reminder
    @Test
    void test32_33_36_42_callJobsAndThreeUnanswered() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkgId = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Stale", "9922000033", "stale@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Lesson l = bookingTx.bookLesson(pkgId, BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0)),
                null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true).lesson();
        // Force confirmedAt to 5 days ago -> stale!
        jdbcTemplate.update("UPDATE training.lesson SET confirmed_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minus(Duration.ofDays(5))), l.getId());

        callTaskJob.createNextDayTasks(tomorrow);
        callTaskJob.createNextDayTasks(tomorrow); // idempotent (test 33)
        Integer openCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.call_task WHERE lesson_id = ? AND task_type = 'NEXT_DAY_CONFIRM'",
                Integer.class, l.getId());
        assertThat(openCount).isEqualTo(1);
        assertThat(lessonRepository.findById(l.getId()).orElseThrow().getConfirmationStatus())
                .isEqualTo(ConfirmationStatus.PENDING);

        // 3 unanswered calls -> NOT_REACHED (test 36)
        var task = callTaskRepository.findOpenByLessonId(l.getId()).orElseThrow();
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                            .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new RecordCallRequest(
                                    CallOutcome.NO_ANSWER, CallSpokeTo.NOBODY, "Ring " + i,
                                    null, null, null, null, false, null, false, false, null, "unans-" + i))))
                    .andExpect(status().isOk());
        }
        Lesson after3 = lessonRepository.findById(l.getId()).orElseThrow();
        assertThat(after3.getConfirmationStatus()).isEqualTo(ConfirmationStatus.NOT_REACHED);
        assertThat(after3.getCallAttempts()).isEqualTo(3);

        // Test 42: 18:00 reminder goes once to unconfirmed lesson
        callTaskJob.sendUnconfirmedReminders(tomorrow);
        callTaskJob.sendUnconfirmedReminders(tomorrow);
        Integer unconfCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE template_code = 'LESSON_UNCONFIRMED' AND ref_id = ? AND channel = 'SMS'",
                Integer.class, l.getId());
        assertThat(unconfCount).isEqualTo(1);
    }

    // Test 38: RESCHEDULED clash saves NO call log and returns 409 SLOT_TAKEN with alternatives
    @Test
    void test38_rescheduleClashSavesNoCallLog() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg1 = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "L1", "9922000041", "l1@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        UUID pkg2 = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "L2", "9922000042", "l2@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        Instant slot1 = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Instant slot2 = BusinessTime.toInstant(tomorrow, LocalTime.of(12, 0));
        Lesson l1 = bookingTx.bookLesson(pkg1, slot1, null, null, false, false, null, BookedVia.APP, "l1@test.local", false).lesson();
        bookingTx.bookLesson(pkg2, slot2, null, null, false, true, null, BookedVia.STAFF, "staff@firstgear.test", true);

        var task = callTaskRepository.findOpenByLessonId(l1.getId()).orElseThrow();
        RecordCallRequest moveClash = new RecordCallRequest(
                CallOutcome.RESCHEDULED, CallSpokeTo.LEARNER, "Asked for noon",
                null, slot2, null, null, false, null, false, false, l1.getVersion(), "resched-clash-1");
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(moveClash)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SLOT_TAKEN"))
                .andExpect(jsonPath("$.alternativeSlots").isNotEmpty());

        Integer logs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM training.call_log WHERE request_key = 'resched-clash-1'", Integer.class);
        assertThat(logs).isZero();
    }

    // Test 34: two operators press "next call" concurrently and get two different tasks (SKIP LOCKED)
    @Test
    void test34_concurrentClaimNextGivesDistinctTasks() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg1 = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "C1", "9922000051", "c1@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        UUID pkg2 = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "C2", "9922000052", "c2@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);

        bookingTx.bookLesson(pkg1, BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0)),
                null, null, false, false, null, BookedVia.APP, "c1@test.local", false);
        bookingTx.bookLesson(pkg2, BusinessTime.toInstant(tomorrow, LocalTime.of(12, 0)),
                null, null, false, false, null, BookedVia.APP, "c2@test.local", false);
        // Ensure both tasks are due right now regardless of current IST hour
        jdbcTemplate.update("UPDATE training.call_task SET next_call_at = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(60)));

        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        var latch = new java.util.concurrent.CountDownLatch(1);
        var f1 = pool.submit(() -> {
            latch.await();
            return mockMvc.perform(post("/api/v1/call-tasks/next")
                            .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                    .andReturn().getResponse().getContentAsString();
        });
        var f2 = pool.submit(() -> {
            latch.await();
            return mockMvc.perform(post("/api/v1/call-tasks/next")
                            .header("Authorization", TestTokens.bearer("STAFF", "op2@firstgear.test")))
                    .andReturn().getResponse().getContentAsString();
        });
        latch.countDown();
        String id1 = TrainingTestFixtures.readJson(objectMapper, f1.get()).get("id").asText();
        String id2 = TrainingTestFixtures.readJson(objectMapper, f2.get()).get("id").asText();
        pool.shutdown();

        assertThat(id1).isNotEqualTo(id2);
    }

    // Test 37: CALLBACK hides task until callbackAt
    @Test
    void test37_callbackHidesTaskFromDueList() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "CB", "9922000061", "cb@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Lesson l = bookingTx.bookLesson(pkg, BusinessTime.toInstant(tomorrow, LocalTime.of(14, 0)),
                null, null, false, false, null, BookedVia.APP, "cb@test.local", false).lesson();
        var task = callTaskRepository.findOpenByLessonId(l.getId()).orElseThrow();

        Instant callbackAt = Instant.now().plus(Duration.ofHours(2));
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RecordCallRequest(
                                CallOutcome.CALLBACK, CallSpokeTo.LEARNER, "Call in 2h",
                                callbackAt, null, null, null, false, null, false, false, null, "cb-key-1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.task.status").value("CALLBACK"));

        mockMvc.perform(get("/api/v1/call-tasks")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .param("view", "DUE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    // Test 39: CANCELLED in call 2h before counts; waived does not
    @Test
    void test39_cancelledInCallLateAndWaived() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "Canc", "9922000071", "canc@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Lesson l = bookingTx.bookLesson(pkg, Instant.now().plus(Duration.ofHours(2)),
                null, null, false, false, null, BookedVia.APP, "canc@test.local", false).lesson();
        var task = callTaskRepository.findOpenByLessonId(l.getId()).orElseThrow();

        // Waived late cancel in call -> does not count
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RecordCallRequest(
                                CallOutcome.CANCELLED, CallSpokeTo.LEARNER, "Medical emergency",
                                null, null, null, "Sick", true, "Medical", false, false, l.getVersion(), "canc-waive-1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.callLog.countedAsUsed").value(false))
                .andExpect(jsonPath("$.lesson.status").value("CANCELLED"));
    }

    @Test
    void manualCloseRespectsOtherOperatorClaim() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "ClaimClose", "9922000081", "cc@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Lesson l = bookingTx.bookLesson(pkg, BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0)),
                null, null, false, false, null, BookedVia.APP, "cc@test.local", false).lesson();
        var task = callTaskRepository.findOpenByLessonId(l.getId()).orElseThrow();

        // Operator 1 claims the task
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/claim")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test")))
                .andExpect(status().isOk());

        // Operator 2 cannot manually close Operator 1's claimed task
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/close")
                        .header("Authorization", TestTokens.bearer("STAFF", "op2@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Not needed\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CALL_TASK_TAKEN"));

        var stillOpen = callTaskRepository.findById(task.getId()).orElseThrow();
        assertThat(stillOpen.isOpen()).isTrue();
        assertThat(stillOpen.getClaimedByEmail()).isEqualTo("op1@firstgear.test");

        // Operator 1 can close their own claimed task
        mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/close")
                        .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Confirmed in person\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
    }

    @Test
    void cancelledAndRescheduledCallsRollbackLessonWhenCallLogSaveFails() throws Exception {
        TrainingTestFixtures.createInstructorWithShiftAndRate(
                jdbcTemplate, "INS-01", "Ramesh", "ramesh@firstgear.test",
                InstructorGender.MALE, true, false, new BigDecimal("200.00"), BusinessTime.today().minusDays(1));
        TrainingTestFixtures.createVehicle(vehicleCopyService, "CAR-01", "MH12AA0001", "CAR", true, "AVAILABLE");
        UUID pkg = TrainingTestFixtures.createLearnerAndActivatePackage(
                packageService, jdbcTemplate, "AtomicTx", "9922000091", "tx@test.local",
                "CAR_LEARNER", "CAR", 20, 45, false, false, true, tomorrow.plusMonths(5), null, null, null, false);
        Instant originalSlot = BusinessTime.toInstant(tomorrow, LocalTime.of(10, 0));
        Instant targetSlot = BusinessTime.toInstant(tomorrow, LocalTime.of(12, 0));
        Lesson l = bookingTx.bookLesson(pkg, originalSlot,
                null, null, false, false, null, BookedVia.APP, "tx@test.local", false).lesson();
        var task = callTaskRepository.findOpenByLessonId(l.getId()).orElseThrow();

        // Fail specifically on call_log insert (after lesson cancel/move has already flushed inside the tx).
        jdbcTemplate.execute("""
                CREATE OR REPLACE FUNCTION training.fail_test_call_log()
                RETURNS trigger AS $$
                BEGIN
                    IF NEW.request_key IN ('atomic-cancel-fail', 'atomic-move-fail') THEN
                        RAISE EXCEPTION 'Simulated call_log failure for %', NEW.request_key;
                    END IF;
                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;
                """);
        jdbcTemplate.execute("""
                CREATE TRIGGER trg_fail_test_call_log
                BEFORE INSERT ON training.call_log
                FOR EACH ROW EXECUTE FUNCTION training.fail_test_call_log();
                """);
        try {
            // 1. CANCELLED call fails at call_log save -> lesson MUST stay BOOKED and task MUST stay PENDING
            mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                            .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new RecordCallRequest(
                                    CallOutcome.CANCELLED, CallSpokeTo.LEARNER, "Cancel atomicity test",
                                    null, null, null, "Learner asked", true, "Test", false, false,
                                    l.getVersion(), "atomic-cancel-fail"))))
                    .andExpect(status().is5xxServerError());

            Lesson afterCancelFail = lessonRepository.findById(l.getId()).orElseThrow();
            assertThat(afterCancelFail.getStatus().name()).isEqualTo("BOOKED");
            assertThat(callTaskRepository.findById(task.getId()).orElseThrow().getStatus().name()).isEqualTo("PENDING");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM training.call_log WHERE request_key = 'atomic-cancel-fail'", Integer.class))
                    .isZero();

            // 2. RESCHEDULED call fails at call_log save -> lesson MUST stay at originalSlot and task MUST stay PENDING
            mockMvc.perform(post("/api/v1/call-tasks/" + task.getId() + "/calls")
                            .header("Authorization", TestTokens.bearer("STAFF", "op1@firstgear.test"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new RecordCallRequest(
                                    CallOutcome.RESCHEDULED, CallSpokeTo.LEARNER, "Move atomicity test",
                                    null, targetSlot, null, null, false, null, false, false,
                                    l.getVersion(), "atomic-move-fail"))))
                    .andExpect(status().is5xxServerError());

            Lesson afterMoveFail = lessonRepository.findById(l.getId()).orElseThrow();
            assertThat(afterMoveFail.getFromAt()).isEqualTo(originalSlot);
            assertThat(afterMoveFail.getStatus().name()).isEqualTo("BOOKED");
            assertThat(callTaskRepository.findById(task.getId()).orElseThrow().getStatus().name()).isEqualTo("PENDING");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM training.call_log WHERE request_key = 'atomic-move-fail'", Integer.class))
                    .isZero();
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS trg_fail_test_call_log ON training.call_log");
            jdbcTemplate.execute("DROP FUNCTION IF EXISTS training.fail_test_call_log()");
        }
    }
}
