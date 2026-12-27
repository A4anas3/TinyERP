package com.firstgear.training.progress;

import com.fasterxml.jackson.databind.JsonNode;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LessonClosed;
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
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProgressAndNotesTest extends ProgressIntegrationTestBase {

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    @Autowired
    private ProgressScheduler progressScheduler;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void test12_instructorCannotWriteNoteForAnotherInstructorsLesson_andRespectsEditWindow() throws Exception {
        UUID insA = UUID.randomUUID();
        UUID insB = UUID.randomUUID();
        UUID learnerId = UUID.randomUUID();
        UUID lessonId = UUID.randomUUID();
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(insA, "Asha", "asha@school.test"));
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(insB, "Ravi", "ravi@school.test"));
        fakeLessonQuery.putLesson(new LessonQuery.LessonRef(
                lessonId, learnerId, insA, "Asha", "CAR", "COMPLETED",
                Instant.now().minusSeconds(7200), Instant.now().minusSeconds(4500)));

        publishCompletedLesson(lessonId, learnerId, "Aarav", insA, "Asha", "asha@school.test",
                LocalDate.now(), Instant.now().minusSeconds(3600));

        String body = """
                {
                  "practised": "Clutch and hill start",
                  "overallRating": 2,
                  "nextFocus": "Practice reverse parking",
                  "staffNote": "Private note",
                  "skills": [{"skillCode": "HILL_START", "rating": 2}],
                  "version": 0
                }
                """;

        // Another instructor cannot write the note (Test 12)
        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "ravi@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        // Owning instructor can write within note_edit_hours
        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "asha@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WRITTEN"))
                .andExpect(jsonPath("$.staffNote").value("Private note"));

        // Move closed timestamp past 48h window: instructor gets 403, staff still succeeds
        jdbcTemplate.update("UPDATE training.lesson_note SET lesson_closed_at = now() - interval '50 hours' WHERE lesson_id = ?", lessonId);
        String updateBody = body.replace("\"version\": 0", "\"version\": 1");
        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "asha@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOTE_EDIT_WINDOW_EXPIRED"));

        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody))
                .andExpect(status().isOk());
    }

    @Test
    void test45_46_47_17_editingNoteRecalculatesOnce_newInstructorSeesNeedsWork_andStaffNoteNeverLeaks() throws Exception {
        UUID ins1 = UUID.randomUUID();
        UUID ins2 = UUID.randomUUID();
        UUID learnerId = UUID.randomUUID();
        UUID enrolmentId = UUID.randomUUID();
        UUID lessonId = UUID.randomUUID();
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(ins1, "Asha", "asha@school.test"));
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(ins2, "Vikram", "vikram@school.test"));
        fakeLessonQuery.putLesson(new LessonQuery.LessonRef(
                lessonId, learnerId, ins1, "Asha", "CAR", "COMPLETED",
                Instant.now().minusSeconds(7200), Instant.now().minusSeconds(4500)));

        publishEnrolmentActivated(enrolmentId, learnerId, "Aarav", "aarav@learner.test",
                "parent@home.test", true, "CAR_LEARNER", "CAR", 4);
        publishCompletedLesson(lessonId, learnerId, "Aarav", ins1, "Asha", "asha@school.test",
                LocalDate.now(), Instant.now().minusSeconds(3600));

        // Write note with HILL_START=2 and REVERSE_PARKING=1
        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "asha@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "practised": "Hill start and parking",
                                  "overallRating": 2,
                                  "nextFocus": "Slow clutch release on slopes",
                                  "staffNote": "SECRET_STAFF_ONLY_TEXT",
                                  "skills": [
                                    {"skillCode": "HILL_START", "rating": 2},
                                    {"skillCode": "REVERSE_PARKING", "rating": 1}
                                  ],
                                  "version": 0
                                }
                                """))
                .andExpect(status().isOk());

        // Edit note: change HILL_START from 2 to 3 (Test 45)
        mockMvc.perform(put("/api/v1/lessons/{id}/note", lessonId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "asha@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "practised": "Hill start and parking",
                                  "overallRating": 3,
                                  "nextFocus": "Mirror checks during reverse parking",
                                  "staffNote": "SECRET_STAFF_ONLY_TEXT",
                                  "skills": [
                                    {"skillCode": "HILL_START", "rating": 3},
                                    {"skillCode": "REVERSE_PARKING", "rating": 1}
                                  ],
                                  "version": 1
                                }
                                """))
                .andExpect(status().isOk());

        Integer times = jdbcTemplate.queryForObject(
                "SELECT times_practised FROM training.learner_skill WHERE learner_id = ? AND skill_code = 'HILL_START'",
                Integer.class, learnerId);
        Integer latest = jdbcTemplate.queryForObject(
                "SELECT latest_rating FROM training.learner_skill WHERE learner_id = ? AND skill_code = 'HILL_START'",
                Integer.class, learnerId);
        assertThat(times).isEqualTo(1);
        assertThat(latest).isEqualTo(3);

        // Any other instructor sees progress including needsWork and nextFocus (Test 46)
        mockMvc.perform(get("/api/v1/learners/{learnerId}/progress", learnerId)
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "vikram@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nextFocus").value("Mirror checks during reverse parking"))
                .andExpect(jsonPath("$.needsWork[0].skillCode").value("REVERSE_PARKING"))
                .andExpect(jsonPath("$.lastNotes[0].staffNote").value("SECRET_STAFF_ONLY_TEXT"))
                .andExpect(jsonPath("$.progressPercent").value(10)); // (3 + 1) / (10 * 4) = 10%

        // Learner view must NEVER contain staffNote (Test 47)
        String learnerJson = mockMvc.perform(get("/api/v1/me/progress")
                        .header("Authorization", TestTokens.bearer("LEARNER", "aarav@learner.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastNotes[0].nextFocus").value("Mirror checks during reverse parking"))
                .andReturn().getResponse().getContentAsString();
        assertThat(learnerJson).doesNotContain("staffNote").doesNotContain("SECRET_STAFF_ONLY_TEXT");

        // Parent WITH permission sees progress WITHOUT staffNote (Test 17 & 47)
        String parentJson = mockMvc.perform(get("/api/v1/me/children/{learnerId}/progress", learnerId)
                        .header("Authorization", TestTokens.bearer("PARENT", "parent@home.test")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(parentJson).doesNotContain("staffNote").doesNotContain("SECRET_STAFF_ONLY_TEXT");

        // Unrelated parent gets 403
        mockMvc.perform(get("/api/v1/me/children/{learnerId}/progress", learnerId)
                        .header("Authorization", TestTokens.bearer("PARENT", "stranger@home.test")))
                .andExpect(status().isForbidden());

        // Revoke parentCanView via LearnerContactChanged -> parent now gets 403 (Test 17)
        eventPublisher.publishEvent(new LearnerContactChanged(
                learnerId, "Aarav", "9999900001", "aarav@learner.test", "Pune",
                "Parent", "9999900002", "parent@home.test", false,
                false, null, null, null, null, false, Instant.now()));
        mockMvc.perform(get("/api/v1/me/children/{learnerId}/progress", learnerId)
                        .header("Authorization", TestTokens.bearer("PARENT", "parent@home.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PARENT_VIEW_DISABLED"));
    }

    @Test
    void feedback_enforcesOwnershipOnce_andCreatesUrgentStaffAlertOnLowRating() throws Exception {
        UUID insId = UUID.randomUUID();
        UUID learnerA = UUID.randomUUID();
        UUID learnerB = UUID.randomUUID();
        UUID lessonId = UUID.randomUUID();
        publishEnrolmentActivated(UUID.randomUUID(), learnerA, "Aarav", "a@test.com", null, false, "CAR_LEARNER", "CAR", 0);
        publishEnrolmentActivated(UUID.randomUUID(), learnerB, "Meera", "b@test.com", null, false, "CAR_LEARNER", "CAR", 0);
        publishCompletedLesson(lessonId, learnerA, "Aarav", insId, "Asha", "asha@school.test",
                LocalDate.now(), Instant.now().minusSeconds(600));

        // Learner B gets 403 on Learner A's lesson (Test 51)
        mockMvc.perform(post("/api/v1/me/lessons/{id}/feedback", lessonId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "b@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\": 1, \"comment\": \"bad\"}"))
                .andExpect(status().isForbidden());

        // Learner A submits 2-star feedback -> creates LOW_RATING notification
        String fbResp = mockMvc.perform(post("/api/v1/me/lessons/{id}/feedback", lessonId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "a@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\": 2, \"comment\": \"Car was late\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String feedbackId = objectMapper.readTree(fbResp).get("id").asText();

        Integer alerts = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM common.notification WHERE template_code = 'LOW_RATING' AND ref_id = ?::uuid",
                Integer.class, feedbackId);
        assertThat(alerts).isEqualTo(1);

        // Second submission refused
        mockMvc.perform(post("/api/v1/me/lessons/{id}/feedback", lessonId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "a@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\": 5}"))
                .andExpect(status().isConflict());

        // Staff lists and handles feedback
        mockMvc.perform(get("/api/v1/lesson-feedback").param("q", "WAS LATE").param("maxRating", "2")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/lesson-feedback").param("q", "unrelated")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        mockMvc.perform(get("/api/v1/lesson-feedback")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        mockMvc.perform(post("/api/v1/lesson-feedback/{id}/handled", feedbackId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\": \"Spoke to learner\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.handledByEmail").value("staff@school.test"));
    }

    @Test
    void lessonClosedSkipsTrialAndTestDay_isIdempotent_andSchedulerRemindsOnce() throws Exception {
        UUID insId = UUID.randomUUID();
        UUID learnerId = UUID.randomUUID();
        UUID lessonId = UUID.randomUUID();
        fakeLessonQuery.putInstructor(new LessonQuery.InstructorRef(insId, "Asha", "asha@school.test"));

        // Trial (null learnerId) skipped
        publishInTx(new LessonClosed(
                UUID.randomUUID(), "LSN-T1", "COMPLETED", "TRIAL", null, null, null,
                insId, "Asha", "asha@school.test", null, "Visitor", null, null,
                "TRIAL", "Trial", LocalDate.now(), Instant.now().minusSeconds(1800), Instant.now(),
                30, null, BigDecimal.ZERO, BigDecimal.ZERO, false, 0, 0, 0, Instant.now()));

        // TEST_DAY skipped
        publishInTx(new LessonClosed(
                UUID.randomUUID(), "LSN-D1", "COMPLETED", "TEST_DAY", UUID.randomUUID(), null, null,
                insId, "Asha", "asha@school.test", learnerId, "Aarav", null, null,
                "CAR_LICENCE", "Car+Licence", LocalDate.now(), Instant.now().minusSeconds(1800), Instant.now(),
                30, null, BigDecimal.ZERO, BigDecimal.ZERO, false, 20, 20, 0, Instant.now()));

        // Normal lesson published twice -> 1 pending note
        publishCompletedLesson(lessonId, learnerId, "Aarav", insId, "Asha", "asha@school.test", LocalDate.now(), Instant.now());
        publishCompletedLesson(lessonId, learnerId, "Aarav", insId, "Asha", "asha@school.test", LocalDate.now(), Instant.now());

        Integer count = jdbcTemplate.queryForObject("SELECT count(*) FROM training.lesson_note", Integer.class);
        assertThat(count).isEqualTo(1);

        // Instructor sees it in /me/notes-to-write
        mockMvc.perform(get("/api/v1/me/notes-to-write")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "asha@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        // Scheduler sends NOTE_MISSING reminder once
        assertThat(progressScheduler.remindMissingNotes()).isEqualTo(1);
        assertThat(progressScheduler.remindMissingNotes()).isEqualTo(0);
    }

    @Test
    void skillsCrud_andListEndpointsHandleEmptyFiltersInvalidSortAndHugeSize() throws Exception {
        // Empty filter first, huge size clamped to 100
        mockMvc.perform(get("/api/v1/skills?size=100000")
                        .header("Authorization", TestTokens.bearer("LEARNER", "any@test.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(16))
                .andExpect(jsonPath("$.size").value(100));

        // Invalid sort -> 400
        mockMvc.perform(get("/api/v1/skills?sort=nonExistentField,asc")
                        .header("Authorization", TestTokens.bearer("LEARNER", "any@test.com")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SORT"));

        // STAFF cannot create skill (OWNER only)
        mockMvc.perform(post("/api/v1/skills")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"NIGHT_DRIVING\",\"name\":\"Night driving\",\"vehicleType\":\"CAR\",\"sortOrder\":110}"))
                .andExpect(status().isForbidden());

        // OWNER creates & updates skill with version
        String created = mockMvc.perform(post("/api/v1/skills")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"NIGHT_DRIVING\",\"name\":\"Night driving\",\"vehicleType\":\"CAR\",\"sortOrder\":110}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(created);
        mockMvc.perform(patch("/api/v1/skills/{id}", node.get("id").asText())
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Highway night driving\",\"version\":0}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Highway night driving"));
    }

    private void publishEnrolmentActivated(UUID enrolmentId, UUID learnerId, String name, String email,
                                           String parentEmail, boolean parentCanView, String courseCode,
                                           String vehicleType, int simulatorSessions) {
        eventPublisher.publishEvent(new EnrolmentActivated(
                enrolmentId, "ENR-1", learnerId, "LRN-1", name, "9999900001", email, "Pune",
                parentEmail, parentCanView, courseCode, "Course", vehicleType, 20, 45, simulatorSessions,
                false, true, true, false, false, BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                false, null, null, null, null, false, false, List.of(), LocalTime.of(7, 0), LocalTime.of(9, 0),
                null, null, null, Instant.now()));
    }

    private void publishCompletedLesson(UUID lessonId, UUID learnerId, String learnerName,
                                        UUID insId, String insName, String insEmail,
                                        LocalDate taughtOn, Instant closedAt) {
        publishInTx(new LessonClosed(
                lessonId, "LSN-001", "COMPLETED", "LESSON", UUID.randomUUID(), UUID.randomUUID(), "CAR-01",
                insId, insName, insEmail, learnerId, learnerName, "9999900001", null,
                "CAR_LEARNER", "Car Learner", taughtOn, closedAt.minusSeconds(2700), closedAt,
                45, 10020, new BigDecimal("200.00"), null, true, 20, 1, 19, closedAt));
    }

    private void publishInTx(Object event) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> eventPublisher.publishEvent(event));
    }
}
