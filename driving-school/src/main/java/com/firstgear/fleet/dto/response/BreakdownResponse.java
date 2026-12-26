package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.BreakdownStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BreakdownResponse(
    UUID id,
    String breakdownNo,
    UUID vehicleId,
    String vehicleCode,
    UUID lessonId,
    Instant reportedAt,
    String reportedByName,
    String reportedByPhone,
    String reportedByEmail,
    String location,
    String problem,
    String photoUrl,
    Instant photoUrlExpiresAt,
    Instant blockedUntil,
    BreakdownStatus status,
    String acknowledgedByEmail,
    Instant acknowledgedAt,
    Integer lessonsAffected,
    Integer lessonsMoved,
    Integer lessonsPending,
    Instant resolvedAt,
    Integer downtimeMinutes,
    BigDecimal repairCost,
    String resolveNote,
    boolean hasRemainingBlock,
    String remainingBlockReason,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
