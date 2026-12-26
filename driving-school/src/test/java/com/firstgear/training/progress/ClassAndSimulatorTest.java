package com.firstgear.training.progress;

import com.fasterxml.jackson.databind.JsonNode;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.support.TestTokens;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.job.ProgressScheduler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ClassAndSimulatorTest extends ProgressIntegrationTestBase {

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    @Autowired
    private ProgressScheduler progressScheduler;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void test48_fifthSimulatorSessionIsRefusedWhenCourseHasFour() throws Exception {
        UUID learnerId = UUID.randomUUID();
        UUID enrolmentId = UUID.randomUUID();
        publishEnrolment(enrolmentId, learnerId, "Aarav", "aarav@sim.test", "CAR", true, true, 4);

        Instant base = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        List<String> sessionIds = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            Instant start = base.plus(i * 2L, ChronoUnit.HOURS);
            Instant end = start.plus(30, ChronoUnit.MINUTES);
            sessionIds.add(createClass("SIMULATOR", "Sim " + (i + 1), "SIM-1", start, end, null, "Trainer", 1));
        }

        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/api/v1/me/classes/{id}/bookings", sessionIds.get(i))
                            .header("Authorization", TestTokens.bearer("LEARNER", "aarav@sim.test")))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(post("/api/v1/me/classes/{id}/bookings", sessionIds.get(4))
                        .header("Authorization", TestTokens.bearer("LEARNER", "aarav@sim.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_SESSION_LEFT"));
    }

    @Test
    void test49_tenConcurrentBookingsForLastPlace_exactlyOneSucceeds() throws Exception {
        List<String> learnerEmails = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            String email = "race" + i + "@class.test";
            learnerEmails.add(email);
            publishEnrolment(UUID.randomUUID(), UUID.randomUUID(), "Learner " + i, email, "CAR", true, true, 4);
        }

        Instant start = Instant.now().plus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        String sessionId = createClass("THEORY", "Traffic rules", "ROOM-1", start, start.plus(1, ChronoUnit.HOURS),
                null, "Teacher", 1);

        ExecutorService pool = Executors.newFixedThreadPool(10);
        CountDownLatch ready = new CountDownLatch(10);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        for (String email : learnerEmails) {
            futures.add(pool.submit(() -> {
                ready.countDown();
                go.await();
                return mockMvc.perform(post("/api/v1/me/classes/{id}/bookings", sessionId)
                                .header("Authorization", TestTokens.bearer("LEARNER", email)))
                        .andReturn().getResponse().getStatus();
            }));
        }
        ready.await();
        go.countDown();

        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> f : futures) {
            statuses.add(f.get());
        }
        pool.shutdown();

        long createdCount = statuses.stream().filter(s -> s == 201).count();
        long conflictCount = statuses.stream().filter(s -> s == 409).count();
        assertThat(createdCount).isEqualTo(1);
        assertThat(conflictCount).isEqualTo(9);

        Integer bookedCount = jdbcTemplate.queryForObject(
                "SELECT booked_count FROM training.class_session WHERE id = ?::uuid", Integer.class, sessionId);
        assertThat(bookedCount).isEqualTo(1);
    }

    @Test
    void roomAndTeacherOverlapRejected_attendanceMarksDone_andLearnerViewHidesOtherNames() throws Exception {
        UUID teacherId = UUID.randomUUID();
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(teacherId, "Suresh", "suresh@school.test"));

        UUID learner1 = UUID.randomUUID();
        UUID learner2 = UUID.randomUUID();
        publishEnrolment(UUID.randomUUID(), learner1, "PrivateNameOne", "l1@cls.test", "CAR", true, true, 4);
        publishEnrolment(UUID.randomUUID(), learner2, "PrivateNameTwo", "l2@cls.test", "CAR", true, true, 4);

        Instant start = Instant.now().plus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        Instant end = start.plus(1, ChronoUnit.HOURS);
        String sessionId = createClass("THEORY", "Basics", "CLASSROOM-A", start, end, teacherId, "Suresh", 10);

        // Room overlap -> 409
        mockMvc.perform(post("/api/v1/classes")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sessionType": "ROAD_SIGNS",
                                  "title": "Overlap room",
                                  "room": "CLASSROOM-A",
                                  "startsAt": "%s",
                                  "endsAt": "%s",
                                  "teacherName": "Other",
                                  "capacity": 10
                                }
                                """.formatted(start.plus(15, ChronoUnit.MINUTES), end.plus(15, ChronoUnit.MINUTES))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TIME_NOT_FREE"));

        // Teacher overlap -> 409
        mockMvc.perform(post("/api/v1/classes")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sessionType": "ROAD_SIGNS",
                                  "title": "Overlap teacher",
                                  "room": "CLASSROOM-B",
                                  "startsAt": "%s",
                                  "endsAt": "%s",
                                  "teacherInstructorId": "%s",
                                  "teacherName": "Suresh",
                                  "capacity": 10
                                }
                                """.formatted(start.plus(15, ChronoUnit.MINUTES), end.plus(15, ChronoUnit.MINUTES), teacherId)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TIME_NOT_FREE"));

        // Both learners book
        String b1Resp = mockMvc.perform(post("/api/v1/classes/{id}/bookings", sessionId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"learnerId\":\"" + learner1 + "\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String b1Id = objectMapper.readTree(b1Resp).get("id").asText();

        String b2Resp = mockMvc.perform(post("/api/v1/classes/{id}/bookings", sessionId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"learnerId\":\"" + learner2 + "\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String b2Id = objectMapper.readTree(b2Resp).get("id").asText();

        // Learner 1 sees /me/classes WITHOUT Learner 2's name
        String myClassesJson = mockMvc.perform(get("/api/v1/me/classes")
                        .header("Authorization", TestTokens.bearer("LEARNER", "l1@cls.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].placesLeft").value(8))
                .andReturn().getResponse().getContentAsString();
        assertThat(myClassesJson).doesNotContain("PrivateNameTwo").doesNotContain("PrivateNameOne");

        // Attendance before start -> 409
        mockMvc.perform(post("/api/v1/classes/{id}/attendance", sessionId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "suresh@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"bookingId\":\"" + b1Id + "\",\"status\":\"ATTENDED\"}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CLASS_NOT_STARTED"));

        // Move class start to past, teacher marks both -> class becomes DONE
        jdbcTemplate.update("UPDATE training.class_session SET starts_at = now() - interval '30 minutes', ends_at = now() + interval '30 minutes' WHERE id = ?::uuid", sessionId);
        mockMvc.perform(post("/api/v1/classes/{id}/attendance", sessionId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "suresh@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"items":[
                                  {"bookingId":"%s","status":"ATTENDED"},
                                  {"bookingId":"%s","status":"MISSED"}
                                ]}
                                """.formatted(b1Id, b2Id)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/classes/{id}", sessionId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"));
    }

    @Test
    void lateCancelCountsAsMissed_enrolmentCancelledFreesSeat_andReminderJobRunsOnce() throws Exception {
        UUID enr1 = UUID.randomUUID();
        UUID learner1 = UUID.randomUUID();
        UUID enr2 = UUID.randomUUID();
        UUID learner2 = UUID.randomUUID();
        publishEnrolment(enr1, learner1, "Asha", "asha@cls.test", "CAR", true, true, 4);
        publishEnrolment(enr2, learner2, "Ravi", "ravi@cls.test", "CAR", true, true, 4);

        Instant tomorrowStart = Instant.now().plus(24, ChronoUnit.HOURS);
        String sessionId = createClass("SIMULATOR", "Sim tomorrow", "SIM-2", tomorrowStart,
                tomorrowStart.plus(30, ChronoUnit.MINUTES), null, "Coach", 2);

        String resp1 = mockMvc.perform(post("/api/v1/me/classes/{id}/bookings", sessionId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "asha@cls.test")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String booking1 = objectMapper.readTree(resp1).get("myBookingId").asText();

        mockMvc.perform(post("/api/v1/me/classes/{id}/bookings", sessionId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "ravi@cls.test")))
                .andExpect(status().isCreated());

        // Reminder job runs for tomorrow's classes (idempotent)
        int sent = progressScheduler.remindTomorrowClasses();
        assertThat(sent).isGreaterThanOrEqualTo(2);
        assertThat(progressScheduler.remindTomorrowClasses()).isEqualTo(0);

        // EnrolmentCancelled cancels learner 2's booking and decrements booked_count
        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                eventPublisher.publishEvent(new EnrolmentCancelled(
                        enr2, "ENR-2", learner2, "Ravi", "CAR_LEARNER", "Moved city", Instant.now())));
        Integer bookedAfterCancel = jdbcTemplate.queryForObject(
                "SELECT booked_count FROM training.class_session WHERE id = ?::uuid", Integer.class, sessionId);
        assertThat(bookedAfterCancel).isEqualTo(1);

        // Move session to start in 1 hour (< 3h late_cancel_hours): learner cancel becomes MISSED
        jdbcTemplate.update("UPDATE training.class_session SET starts_at = now() + interval '1 hour', ends_at = now() + interval '90 minutes' WHERE id = ?::uuid", sessionId);
        mockMvc.perform(post("/api/v1/me/class-bookings/{id}/cancel", booking1)
                        .header("Authorization", TestTokens.bearer("LEARNER", "asha@cls.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.myBookingStatus").value("MISSED"));
    }

    @Test
    void classListEndpointsHandleEmptyFiltersInvalidSortAndHugeSize() throws Exception {
        mockMvc.perform(get("/api/v1/classes?size=100000")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));

        mockMvc.perform(get("/api/v1/classes?sort=badField,asc")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SORT"));
    }

    private String createClass(String type, String title, String room, Instant start, Instant end,
                               UUID teacherId, String teacherName, int capacity) throws Exception {
        String teacherField = teacherId == null ? "" : "\"teacherInstructorId\":\"" + teacherId + "\",";
        String resp = mockMvc.perform(post("/api/v1/classes")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sessionType": "%s",
                                  "title": "%s",
                                  "room": "%s",
                                  "startsAt": "%s",
                                  "endsAt": "%s",
                                  %s
                                  "teacherName": "%s",
                                  "capacity": %d
                                }
                                """.formatted(type, title, room, start, end, teacherField, teacherName, capacity)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode arr = objectMapper.readTree(resp);
        return arr.get(0).get("id").asText();
    }

    private void publishEnrolment(UUID enrolmentId, UUID learnerId, String name, String email,
                                  String vehicleType, boolean theory, boolean roadSigns, int simSessions) {
        eventPublisher.publishEvent(new EnrolmentActivated(
                enrolmentId, "ENR-" + enrolmentId.toString().substring(0, 4),
                learnerId, "LRN-1", name, "9999900001", email, "Pune",
                null, false, "CAR_LEARNER", "Car Learner", vehicleType, 20, 45, simSessions,
                false, theory, roadSigns, false, false, BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                false, null, null, null, null, false, false, List.of(), LocalTime.of(7, 0), LocalTime.of(9, 0),
                null, null, null, Instant.now()));
    }
}
