package com.firstgear.learner.controller;

import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/learners/{learnerId}/scheduling-requests")
@PreAuthorize("hasAnyRole('STAFF','OWNER')")
public class SchedulingRequestController {
    private final JdbcTemplate jdbc;
    private final CurrentUserProvider users;

    public enum Channel { CALL, WHATSAPP, IN_PERSON }
    public record Request(@NotNull Channel channel, @NotBlank @Size(max = 500) String text) {}
    public record Entry(UUID id, String channel, String text, String recordedBy, Instant recordedAt) {}

    @GetMapping
    public List<Entry> recent(@PathVariable UUID learnerId) {
        return jdbc.query("""
                SELECT id, channel, request_text, recorded_by, recorded_at
                FROM learner.scheduling_request WHERE learner_id = ?
                ORDER BY recorded_at DESC LIMIT 20
                """, (rs, n) -> new Entry(rs.getObject("id", UUID.class), rs.getString("channel"),
                rs.getString("request_text"), rs.getString("recorded_by"),
                rs.getTimestamp("recorded_at").toInstant()), learnerId);
    }

    @PostMapping
    public void save(@PathVariable UUID learnerId, @Valid @RequestBody Request request) {
        int count = jdbc.update("""
                INSERT INTO learner.scheduling_request (learner_id, channel, request_text, recorded_by)
                SELECT id, ?, ?, ? FROM learner.learner WHERE id = ?
                """, request.channel().name(), request.text().strip(), users.require().email(), learnerId);
        if (count == 0) throw new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found.");
    }
}
