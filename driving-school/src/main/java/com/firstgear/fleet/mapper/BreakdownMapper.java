package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.entity.Breakdown;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class BreakdownMapper {

    private final FleetFileUrls fileUrls;

    public BreakdownResponse toResponse(Breakdown breakdown) {
        return toResponse(breakdown, false, null);
    }

    public BreakdownResponse toResponse(
        Breakdown breakdown,
        boolean hasRemainingBlock,
        String remainingBlockReason
    ) {
        FleetFileUrls.SignedLink photo = fileUrls.sign(breakdown.getPhotoPath());
        return new BreakdownResponse(
            breakdown.getId(),
            breakdown.getBreakdownNo(),
            breakdown.getVehicleId(),
            breakdown.getVehicleCode(),
            breakdown.getLessonId(),
            breakdown.getReportedAt(),
            breakdown.getReportedByName(),
            breakdown.getReportedByPhone(),
            breakdown.getReportedByEmail(),
            breakdown.getLocation(),
            breakdown.getProblem(),
            photo.url(),
            photo.expiresAt(),
            breakdown.getBlockedUntil(),
            breakdown.getStatus(),
            breakdown.getAcknowledgedByEmail(),
            breakdown.getAcknowledgedAt(),
            breakdown.getLessonsAffected(),
            breakdown.getLessonsMoved(),
            breakdown.getLessonsPending(),
            breakdown.getResolvedAt(),
            breakdown.getDowntimeMinutes(),
            breakdown.getRepairCost(),
            breakdown.getResolveNote(),
            hasRemainingBlock,
            remainingBlockReason,
            breakdown.getCreatedAt(),
            breakdown.getUpdatedAt(),
            breakdown.getVersion()
        );
    }
}
