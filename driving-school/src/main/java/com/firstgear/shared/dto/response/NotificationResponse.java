package com.firstgear.shared.dto.response;

import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.entity.NotificationStatus;

import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        NotificationChannel channel,
        String recipientRole,
        String templateCode,
        String title,
        String body,
        NotificationPriority priority,
        String refType,
        UUID refId,
        Instant scheduledFor,
        NotificationStatus status,
        Instant sentAt,
        Instant readAt,
        Instant createdAt
) {
}
