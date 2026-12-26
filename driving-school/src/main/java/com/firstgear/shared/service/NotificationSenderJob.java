package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.entity.NotificationStatus;
import com.firstgear.shared.mapper.NotificationMapper;
import com.firstgear.shared.repository.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Polls pending notifications every minute, sends URGENT items first,
 * retries up to 3 attempts, and pushes URGENT IN_APP alerts to connected staff via SSE.
 */
@Component
public class NotificationSenderJob {

    private static final Logger log = LoggerFactory.getLogger(NotificationSenderJob.class);

    private final NotificationRepository notificationRepository;
    private final MessageSender messageSender;
    private final NotificationSseService sseService;
    private final NotificationMapper notificationMapper;
    private final int maxAttempts;
    private final int batchSize;

    public NotificationSenderJob(NotificationRepository notificationRepository,
                                 MessageSender messageSender,
                                 NotificationSseService sseService,
                                 NotificationMapper notificationMapper,
                                 @Value("${app.notifications.max-attempts:3}") int maxAttempts,
                                 @Value("${app.notifications.batch-size:50}") int batchSize) {
        this.notificationRepository = notificationRepository;
        this.messageSender = messageSender;
        this.sseService = sseService;
        this.notificationMapper = notificationMapper;
        this.maxAttempts = maxAttempts;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${app.notifications.poll-interval-ms:60000}")
    @Transactional
    public void dispatchDueNotifications() {
        List<Notification> due = notificationRepository.findDueNotifications(
                NotificationStatus.PENDING,
                Instant.now(),
                maxAttempts,
                PageRequest.of(0, batchSize)
        );
        for (Notification n : due) {
            int attempt = (n.getAttempts() == null ? 0 : n.getAttempts()) + 1;
            n.setAttempts(attempt);
            try {
                messageSender.send(n);
                if (n.getChannel() == NotificationChannel.IN_APP
                        && n.getPriority() == NotificationPriority.URGENT) {
                    sseService.pushUrgent(notificationMapper.toResponse(n));
                }
                n.setStatus(NotificationStatus.SENT);
                n.setSentAt(Instant.now());
                n.setLastError(null);
            } catch (Exception ex) {
                String message = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
                if (message.length() > 500) {
                    message = message.substring(0, 500);
                }
                n.setLastError(message);
                if (attempt >= maxAttempts) {
                    n.setStatus(NotificationStatus.FAILED);
                    log.warn("Notification {} failed permanently after {} attempts", n.getId(), attempt);
                }
            }
            notificationRepository.save(n);
        }
    }
}
