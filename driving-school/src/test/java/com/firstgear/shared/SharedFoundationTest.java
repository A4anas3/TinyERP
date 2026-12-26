package com.firstgear.shared;

import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import com.firstgear.training.api.LessonQuery;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SharedFoundationTest extends IntegrationTestBase {

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private TrainingApi trainingApi;

    @Autowired
    private LessonQuery lessonQuery;

    @Autowired
    private FileStorageService fileStorageService;

    @Test
    void r1_userTokenGetsNoAccessByDefault() throws Exception {
        mockMvc.perform(get("/api/v1/health/me")
                        .header("Authorization", TestTokens.bearer("USER", "stranger@example.test")))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/courses")
                        .header("Authorization", TestTokens.bearer("USER", "stranger@example.test")))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/learners")
                        .header("Authorization", TestTokens.bearer("ADMIN", "admin@example.test")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void s1_learnerDoesNotSeeOtherLearnersRoleNotifications() throws Exception {
        // Message addressed to role LEARNER with no email (e.g., phone-only learner)
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "LEARNER",
                "Other Learner",
                "9999900001",
                null,
                "ENROLMENT_ACTIVATED",
                "Private enrolment message",
                "Secret info for another learner",
                NotificationPriority.NORMAL,
                "ENROLMENT",
                UUID.randomUUID(),
                "S1_LEARNER_INAPP:" + UUID.randomUUID(),
                Instant.now()
        ));
        // SMS addressed to role LEARNER with no email
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.SMS,
                "LEARNER",
                "Other Learner",
                "9999900001",
                null,
                "ENROLMENT_FORM_SENT",
                "Sign form",
                "https://secret/token",
                NotificationPriority.NORMAL,
                "ENROLMENT",
                UUID.randomUUID(),
                "S1_LEARNER_SMS:" + UUID.randomUUID(),
                Instant.now()
        ));
        // Message explicitly for alice@example.test
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "LEARNER",
                "Alice",
                "9999900002",
                "alice@example.test",
                "OWN_MSG",
                "Alice own message",
                "Hello Alice",
                NotificationPriority.NORMAL,
                "ENROLMENT",
                UUID.randomUUID(),
                "S1_ALICE:" + UUID.randomUUID(),
                Instant.now()
        ));
        // Staff shared inbox IN_APP notification
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "STAFF",
                "Staff",
                null,
                null,
                "STAFF_ALERT",
                "Staff shared alert",
                "Check licence case",
                NotificationPriority.NORMAL,
                "LICENCE_CASE",
                UUID.randomUUID(),
                "S1_STAFF:" + UUID.randomUUID(),
                Instant.now()
        ));

        mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", TestTokens.bearer("LEARNER", "alice@example.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Alice own message"));

        mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Staff shared alert"));
    }

    @Test
    void s7_unknownPathReturns404AndWrongMethodReturns405() throws Exception {
        mockMvc.perform(get("/api/v1/does-not-exist")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        mockMvc.perform(delete("/api/v1/courses")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test")))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void s9_pageSizeIsCappedAt100() throws Exception {
        mockMvc.perform(get("/api/v1/notifications?size=100000")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));
    }

    @Test
    void contracts_stubTrainingApiAndLessonQueryAndFileClaim() {
        assertThat(trainingApi.hasFutureLessons(UUID.randomUUID())).isFalse();

        TrainingApi.ReservedTestCarResult reserved = trainingApi.reserveTestCar(
                new TrainingApi.ReserveTestCarCommand(
                        UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                        "Test Learner", "CAR", Instant.now().plusSeconds(86400), "Pune RTO"
                )
        );
        assertThat(reserved.held()).isFalse();
        assertThat(reserved.reason()).isNotBlank();

        assertThat(lessonQuery.findLesson(UUID.randomUUID())).isEmpty();
        assertThat(lessonQuery.currentInstructor()).isEmpty();
        assertThat(lessonQuery.findActivePackage(UUID.randomUUID(), "CAR")).isEmpty();

        String savedPath = fileStorageService.saveInternalBytes(
                "test-docs", "hello.png", "image/png", new byte[]{1, 2, 3, 4});
        fileStorageService.claimUpload(savedPath, "test-docs", "test@example.test");

        assertThatThrownBy(() -> fileStorageService.claimUpload(
                "test-docs/does-not-exist.png", "test-docs", "test@example.test"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void contracts_e1AndE2RecordsCarryNewFields() {
        Set<String> lessonClosedFields = Arrays.stream(LessonClosed.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());
        assertThat(lessonClosedFields).contains("enrolmentId", "learnerEmail");

        Set<String> enrolmentActivatedFields = Arrays.stream(EnrolmentActivated.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());
        assertThat(enrolmentActivatedFields).contains(
                "hasLearnerLicence", "preferredDays", "preferredTimeFrom", "preferredTimeTo");
    }
}
