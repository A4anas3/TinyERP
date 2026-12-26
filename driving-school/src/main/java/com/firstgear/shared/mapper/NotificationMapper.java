package com.firstgear.shared.mapper;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.entity.Notification;
import org.springframework.stereotype.Component;

@Component
public class NotificationMapper {
    public NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getChannel(),
                n.getRecipientRole(),
                n.getTemplateCode(),
                n.getTitle(),
                n.getBody(),
                n.getPriority(),
                n.getRefType(),
                n.getRefId(),
                n.getScheduledFor(),
                n.getStatus(),
                n.getSentAt(),
                n.getReadAt(),
                n.getCreatedAt()
        );
    }
}
