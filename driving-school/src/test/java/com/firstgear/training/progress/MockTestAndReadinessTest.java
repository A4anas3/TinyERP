package com.firstgear.training.progress;

import com.fasterxml.jackson.databind.JsonNode;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.support.TestTokens;
import com.firstgear.training.progress.job.ProgressScheduler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MockTestAndReadinessTest extends ProgressIntegrationTestBase {

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    @Autowired
    private ProgressScheduler progressScheduler;

    @Test
    void searchReadinessBeforePagingAndCombineWithStatus() throws Exception {
        publishEnrolment(UUID.randomUUID(), UUID.randomUUID(), "Aarav", "one@test.com", "CAR_LEARNER", "CAR");
        publishEnrolment(UUID.randomUUID(), UUID.randomUUID(), "Meera Patil", "two@test.com", "CAR_LEARNER", "CAR");
        String token = TestTokens.bearer("STAFF", "staff@school.test");
        mockMvc.perform(get("/api/v1/mock-readiness").param("size", "1").param("q", " meera P ")
                        .param("attempted", "false").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].learnerName").value("Meera Patil"));
        mockMvc.perform(get("/api/v1/mock-readiness").param("q", "900001").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(2));
        mockMvc.perform(get("/api/v1/mock-readiness").param("q", "meera").param("attempted", "true")
                        .param("ready", "false").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        mockMvc.perform(get("/api/v1/mock-readiness").param("q", "%").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        mockMvc.perform(get("/api/v1/skills").param("q", "clutch_co").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1));
    }

    @Test
    void test18_51_mockTestHidesAnswersBeforeSubmit_andBlocksOtherLearner() throws Exception {
        UUID learnerA = UUID.randomUUID();
        UUID learnerB = UUID.randomUUID();
        publishEnrolment(UUID.randomUUID(), learnerA, "Aarav", "ma@test.com", "CAR_LEARNER", "CAR");
        publishEnrolment(UUID.randomUUID(), learnerB, "Meera", "mb@test.com", "CAR_LEARNER", "CAR");

        String startedJson = mockMvc.perform(post("/api/v1/me/mock-tests")
                        .header("Authorization", TestTokens.bearer("LEARNER", "ma@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleType\":\"CAR\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.questionCount").value(15))
                .andReturn().getResponse().getContentAsString();

        // Test 18: right answers and explanations must NOT appear before submit
        assertThat(startedJson).doesNotContain("correctOption").doesNotContain("explanation");

        String testId = objectMapper.readTree(startedJson).get("id").asText();

        // Starting again while open returns the exact same test
        mockMvc.perform(post("/api/v1/me/mock-tests")
                        .header("Authorization", TestTokens.bearer("LEARNER", "ma@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleType\":\"CAR\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(testId));

        // GET while STARTED also omits right answers
        String getJson = mockMvc.perform(get("/api/v1/me/mock-tests/{id}", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "ma@test.com")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(getJson).doesNotContain("correctOption").doesNotContain("explanation");

        // Test 51: Learner B cannot read or submit Learner A's test
        mockMvc.perform(get("/api/v1/me/mock-tests/{id}", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "mb@test.com")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/me/mock-tests/{id}/submit", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "mb@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[]}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void test19_threeGoodScoresMakeReady_oneLowRemovesIt_andUpdatesLicenceCase() throws Exception {
        UUID learnerId = UUID.randomUUID();
        publishEnrolment(UUID.randomUUID(), learnerId, "Aarav", "ready@test.com", "CAR_LEARNER", "CAR");

        // Insert a learner + licence_case row directly so we can assert MockReadinessChanged updates it
        jdbcTemplate.update("""
                INSERT INTO learner.learner (id, learner_no, full_name, phone, email, date_of_birth, status, fee_due, version)
                VALUES (?, 'LRN-READY', 'Aarav', '9999900001', 'ready@test.com', DATE '2000-01-01', 'ACTIVE', 0, 0)
                """, learnerId);
        jdbcTemplate.update("""
                INSERT INTO learner.licence_case (id, learner_id, learner_name, learner_phone, vehicle_type, stage, mock_ready, version)
                VALUES (?, ?, 'Aarav', '9999900001', 'CAR', 'DOCS_PENDING', false, 0)
                """, UUID.randomUUID(), learnerId);

        // First 2 attempts at 100% -> not ready yet
        takeMockTest("ready@test.com", "CAR", true);
        JsonNode second = takeMockTest("ready@test.com", "CAR", true);
        assertThat(second.get("mockReady").asBoolean()).isFalse();
        assertThat(second.get("goodInARow").asInt()).isEqualTo(2);

        // Third attempt at 100% -> READY!
        JsonNode third = takeMockTest("ready@test.com", "CAR", true);
        assertThat(third.get("mockReady").asBoolean()).isTrue();
        assertThat(third.get("goodInARow").asInt()).isEqualTo(3);

        Boolean caseReady = jdbcTemplate.queryForObject(
                "SELECT mock_ready FROM learner.licence_case WHERE learner_id = ?", Boolean.class, learnerId);
        Integer caseScore = jdbcTemplate.queryForObject(
                "SELECT mock_last_score FROM learner.licence_case WHERE learner_id = ?", Integer.class, learnerId);
        assertThat(caseReady).isTrue();
        assertThat(caseScore).isEqualTo(100);

        // Fourth attempt at 0% -> readiness removed!
        JsonNode fourth = takeMockTest("ready@test.com", "CAR", false);
        assertThat(fourth.get("mockReady").asBoolean()).isFalse();
        assertThat(fourth.get("goodInARow").asInt()).isEqualTo(0);

        Boolean caseReadyAfter = jdbcTemplate.queryForObject(
                "SELECT mock_ready FROM learner.licence_case WHERE learner_id = ?", Boolean.class, learnerId);
        assertThat(caseReadyAfter).isFalse();
    }

    @Test
    void test50_editingQuestionDoesNotChangeSubmittedMockResult() throws Exception {
        UUID learnerId = UUID.randomUUID();
        publishEnrolment(UUID.randomUUID(), learnerId, "Aarav", "snap@test.com", "CAR_LEARNER", "CAR");
        JsonNode result = takeMockTest("snap@test.com", "CAR", true);
        String testId = result.get("id").asText();
        String originalQuestionText = result.get("answers").get(0).get("questionText").asText();
        int originalCorrectOption = result.get("answers").get(0).get("correctOption").asInt();

        UUID questionId = jdbcTemplate.queryForObject(
                "SELECT question_id FROM training.mock_answer WHERE mock_test_id = ?::uuid AND question_no = 1",
                UUID.class, testId);
        Long version = jdbcTemplate.queryForObject(
                "SELECT version FROM training.question WHERE id = ?", Long.class, questionId);

        int newCorrect = (originalCorrectOption % 4) + 1;
        mockMvc.perform(patch("/api/v1/questions/{id}", questionId)
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "questionText": "COMPLETELY EDITED QUESTION",
                                  "correctOption": %d,
                                  "version": %d
                                }
                                """.formatted(newCorrect, version)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/me/mock-tests/{id}", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "snap@test.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answers[0].questionText").value(originalQuestionText))
                .andExpect(jsonPath("$.answers[0].correctOption").value(originalCorrectOption))
                .andExpect(jsonPath("$.answers[0].isCorrect").value(true));
    }

    @Test
    void lateSubmitPersistsExpiredStatus_schedulerExpiresOverdue_andRefresherSkipsReadiness() throws Exception {
        UUID learnerId = UUID.randomUUID();
        UUID refresherId = UUID.randomUUID();
        publishEnrolment(UUID.randomUUID(), learnerId, "Aarav", "exp@test.com", "CAR_LEARNER", "CAR");
        publishEnrolment(UUID.randomUUID(), refresherId, "Old", "ref@test.com", "REFRESHER", "CAR");

        // Refresher course must NOT create readiness row
        Integer refresherReadiness = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM training.readiness WHERE learner_id = ?", Integer.class, refresherId);
        assertThat(refresherReadiness).isEqualTo(0);

        String startedJson = mockMvc.perform(post("/api/v1/me/mock-tests")
                        .header("Authorization", TestTokens.bearer("LEARNER", "exp@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleType\":\"CAR\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String testId = objectMapper.readTree(startedJson).get("id").asText();

        // Expire past grace window
        jdbcTemplate.update("UPDATE training.mock_test SET expires_at = now() - interval '2 minutes' WHERE id = ?::uuid", testId);

        mockMvc.perform(post("/api/v1/me/mock-tests/{id}/submit", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", "exp@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEST_EXPIRED"));

        String statusAfter = jdbcTemplate.queryForObject(
                "SELECT status FROM training.mock_test WHERE id = ?::uuid", String.class, testId);
        assertThat(statusAfter).isEqualTo("EXPIRED");

        // Start a new test, expire it in DB, let scheduler expire it
        String started2 = mockMvc.perform(post("/api/v1/me/mock-tests")
                        .header("Authorization", TestTokens.bearer("LEARNER", "exp@test.com"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleType\":\"CAR\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String testId2 = objectMapper.readTree(started2).get("id").asText();
        jdbcTemplate.update("UPDATE training.mock_test SET expires_at = now() - interval '2 minutes' WHERE id = ?::uuid", testId2);

        assertThat(progressScheduler.expireOverdueMockTests()).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM training.mock_test WHERE id = ?::uuid", String.class, testId2))
                .isEqualTo("EXPIRED");
    }

    @Test
    void questionAndReadinessListEndpointsHandleEmptyFiltersSearchWildcardsInvalidSortAndHugeSize() throws Exception {
        mockMvc.perform(get("/api/v1/questions?size=100000")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(20))
                .andExpect(jsonPath("$.size").value(100));

        // Escaped % returns 0 instead of everyone
        mockMvc.perform(get("/api/v1/questions?q=%25")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        mockMvc.perform(get("/api/v1/questions?sort=bad,asc")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@school.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SORT"));

        mockMvc.perform(get("/api/v1/mock-readiness?size=100000")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "i@school.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));

        mockMvc.perform(get("/api/v1/mock-readiness?sort=bad,asc")
                        .header("Authorization", TestTokens.bearer("INSTRUCTOR", "i@school.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SORT"));
    }

    private JsonNode takeMockTest(String email, String vehicleType, boolean answerAllCorrectly) throws Exception {
        String startedJson = mockMvc.perform(post("/api/v1/me/mock-tests")
                        .header("Authorization", TestTokens.bearer("LEARNER", email))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleType\":\"" + vehicleType + "\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String testId = objectMapper.readTree(startedJson).get("id").asText();

        List<String> items = new ArrayList<>();
        if (answerAllCorrectly) {
            jdbcTemplate.query(
                    "SELECT question_no, correct_option FROM training.mock_answer WHERE mock_test_id = ?::uuid ORDER BY question_no",
                    rs -> {
                        items.add("{\"questionNo\":" + rs.getInt(1) + ",\"chosenOption\":" + rs.getInt(2) + "}");
                    },
                    testId
            );
        }
        String submitResp = mockMvc.perform(post("/api/v1/me/mock-tests/{id}/submit", testId)
                        .header("Authorization", TestTokens.bearer("LEARNER", email))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[" + String.join(",", items) + "]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(submitResp);
    }

    private void publishEnrolment(UUID enrolmentId, UUID learnerId, String name, String email,
                                  String courseCode, String vehicleType) {
        eventPublisher.publishEvent(new EnrolmentActivated(
                enrolmentId, "ENR-1", learnerId, "LRN-1", name, "9999900001", email, "Pune",
                null, false, courseCode, "Course", vehicleType, 20, 45, 4,
                false, true, true, false, false, BigDecimal.ZERO, new BigDecimal("450.00"),
                new BigDecimal("7500.00"), BigDecimal.ZERO, new BigDecimal("7500.00"),
                false, null, null, null, null, false, false, List.of(), LocalTime.of(7, 0), LocalTime.of(9, 0),
                null, null, null, Instant.now()));
    }
}
