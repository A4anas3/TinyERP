package com.firstgear.shared.service;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.entity.NotificationStatus;
import com.firstgear.shared.mapper.NotificationMapper;
import com.firstgear.shared.repository.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Dispatches pending notifications safely across concurrent workers:
 * - Claims rows in a short transaction using FOR UPDATE SKIP LOCKED and a lease timestamp (S15).
 * - Sends messages strictly OUTSIDE any database transaction.
 * - Retries failed messages with exponential backoff via next_attempt_at.
 * - Dispatches URGENT notifications immediately after commit (S3).
 */
@Component
public class NotificationSenderJob {

    private static final Logger log = LoggerFactory.getLogger(NotificationSenderJob.class);
    private static final Duration CLAIM_LEASE = Duration.ofMinutes(2);

    private final NotificationRepository notificationRepository;
    private final MessageSender messageSender;
    private final NotificationSseService sseService;
    private final NotificationMapper notificationMapper;
    private final TransactionTemplate requiresNewTx;
    private final int maxAttempts;
    private final int batchSize;

    public NotificationSenderJob(NotificationRepository notificationRepository,
                                 MessageSender messageSender,
                                 NotificationSseService sseService,
                                 NotificationMapper notificationMapper,
                                 PlatformTransactionManager transactionManager,
                                 @Value("${app.notifications.max-attempts:3}") int maxAttempts,
                                 @Value("${app.notifications.batch-size:50}") int batchSize) {
        this.notificationRepository = notificationRepository;
        this.messageSender = messageSender;
        this.sseService = sseService;
        this.notificationMapper = notificationMapper;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.maxAttempts = maxAttempts;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${app.notifications.poll-interval-ms:60000}")
    public void dispatchDueNotifications() {
        List<ClaimedNotification> claimed = claimBatch(Instant.now());
        for (ClaimedNotification item : claimed) {
            deliverAndRecord(item);
        }
    }

    /**
     * S3: Immediately dispatch URGENT notifications after the enqueueing transaction commits.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onUrgentEnqueued(UrgentNotificationEnqueued event) {
        try {
            dispatchSingle(event.notificationId());
        } catch (Exception ex) {
            log.warn("Immediate dispatch failed for urgent notification {}; scheduler will retry",
                    event.notificationId(), ex);
        }
    }

    public boolean dispatchSingle(UUID notificationId) {
        Optional<ClaimedNotification> claimed = claimOne(notificationId, Instant.now());
        if (claimed.isEmpty()) {
            return false;
        }
        deliverAndRecord(claimed.get());
        return true;
    }

    public static Duration computeBackoff(int attempt) {
        return switch (attempt) {
            case 1 -> Duration.ofMinutes(1);
            case 2 -> Duration.ofMinutes(5);
            default -> Duration.ofMinutes(15);
        };
    }

    private List<ClaimedNotification> claimBatch(Instant now) {
        return requiresNewTx.execute(status -> {
            List<Notification> rows = notificationRepository.findDueForUpdateSkipLocked(now, maxAttempts, batchSize);
            return rows.stream().map(n -> markClaimed(n, now)).toList();
        });
    }

    private Optional<ClaimedNotification> claimOne(UUID notificationId, Instant now) {
        return requiresNewTx.execute(status ->
                notificationRepository.findByIdForUpdateSkipLocked(notificationId, now, maxAttempts)
                        .map(n -> markClaimed(n, now)));
    }

    private ClaimedNotification markClaimed(Notification n, Instant now) {
        int attempt = (n.getAttempts() == null ? 0 : n.getAttempts()) + 1;
        n.setAttempts(attempt);
        n.setNextAttemptAt(now.plus(CLAIM_LEASE));
        notificationRepository.save(n);
        NotificationResponse response = notificationMapper.toResponse(n);
        return new ClaimedNotification(n, response, attempt);
    }

    private void deliverAndRecord(ClaimedNotification item) {
        Notification notification = item.notification();
        try {
            // Send strictly outside any open DB transaction.
            messageSender.send(notification);
            if (notification.getChannel() == NotificationChannel.IN_APP
                    && notification.getPriority() == NotificationPriority.URGENT) {
                sseService.pushUrgent(item.response());
            }
            markSent(notification.getId());
        } catch (Exception ex) {
            String message = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
            if (message.length() > 500) {
                message = message.substring(0, 500);
            }
            markFailedOrRetry(notification.getId(), item.attempt(), message);
        }
    }

    private void markSent(UUID id) {
        requiresNewTx.executeWithoutResult(status -> notificationRepository.findById(id).ifPresent(n -> {
            n.setStatus(NotificationStatus.SENT);
            n.setSentAt(Instant.now());
            n.setLastError(null);
            n.setNextAttemptAt(null);
            notificationRepository.save(n);
        }));
    }

    private void markFailedOrRetry(UUID id, int attempt, String errorMessage) {
        requiresNewTx.executeWithoutResult(status -> notificationRepository.findById(id).ifPresent(n -> {
            n.setLastError(errorMessage);
            if (attempt >= maxAttempts) {
                n.setStatus(NotificationStatus.FAILED);
                n.setNextAttemptAt(null);
                log.warn("Notification {} failed permanently after {} attempts", id, attempt);
            } else {
                Instant retryAt = Instant.now().plus(computeBackoff(attempt));
                n.setNextAttemptAt(retryAt);
                log.debug("Notification {} attempt {} failed; retrying at {}", id, attempt, retryAt);
            }
            notificationRepository.save(n);
        }));
    }

    private record ClaimedNotification(Notification notification, NotificationResponse response, int attempt) {
    }
}
