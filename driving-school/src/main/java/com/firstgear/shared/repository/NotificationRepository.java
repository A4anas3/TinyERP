package com.firstgear.shared.repository;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    boolean existsByDedupeKey(String dedupeKey);

    Optional<Notification> findByDedupeKey(String dedupeKey);

    /**
     * Claims a batch of due notifications using FOR UPDATE SKIP LOCKED so concurrent workers
     * never send the same message twice (S15).
     */
    @Query(value = """
            SELECT * FROM common.notification n
            WHERE n.status = 'PENDING'
              AND n.scheduled_for <= :now
              AND (n.next_attempt_at IS NULL OR n.next_attempt_at <= :now)
              AND n.attempts < :maxAttempts
            ORDER BY CASE WHEN n.priority = 'URGENT' THEN 0 ELSE 1 END,
                     n.scheduled_for ASC
            LIMIT :batchSize
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<Notification> findDueForUpdateSkipLocked(@Param("now") Instant now,
                                                  @Param("maxAttempts") int maxAttempts,
                                                  @Param("batchSize") int batchSize);

    @Query(value = """
            SELECT * FROM common.notification n
            WHERE n.id = :id
              AND n.status = 'PENDING'
              AND n.scheduled_for <= :now
              AND (n.next_attempt_at IS NULL OR n.next_attempt_at <= :now)
              AND n.attempts < :maxAttempts
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    Optional<Notification> findByIdForUpdateSkipLocked(@Param("id") UUID id,
                                                       @Param("now") Instant now,
                                                       @Param("maxAttempts") int maxAttempts);

    // S24: No hardcoded ORDER BY here; ordering comes from Pageable (defaulted in NotificationService).
    @Query("""
            SELECT new com.firstgear.shared.dto.response.NotificationResponse(
                n.id, n.channel, n.recipientRole, n.templateCode, n.title, n.body,
                n.priority, n.refType, n.refId, n.scheduledFor, n.status, n.sentAt, n.readAt, n.createdAt
            )
            FROM Notification n
            WHERE (:email IS NOT NULL AND lower(n.recipientEmail) = lower(:email))
               OR (:role IS NOT NULL AND n.recipientRole = :role AND n.recipientEmail IS NULL
                   AND n.channel = com.firstgear.shared.entity.NotificationChannel.IN_APP)
            """)
    Page<NotificationResponse> findForRecipient(@Param("email") String email,
                                                @Param("role") String role,
                                                Pageable pageable);

    // S24: No hardcoded ORDER BY here; ordering comes from Pageable (defaulted in NotificationService).
    @Query("""
            SELECT new com.firstgear.shared.dto.response.NotificationResponse(
                n.id, n.channel, n.recipientRole, n.templateCode, n.title, n.body,
                n.priority, n.refType, n.refId, n.scheduledFor, n.status, n.sentAt, n.readAt, n.createdAt
            )
            FROM Notification n
            WHERE ((:email IS NOT NULL AND lower(n.recipientEmail) = lower(:email))
               OR (:role IS NOT NULL AND n.recipientRole = :role AND n.recipientEmail IS NULL
                   AND n.channel = com.firstgear.shared.entity.NotificationChannel.IN_APP))
              AND n.readAt IS NULL
            """)
    Page<NotificationResponse> findUnreadForRecipient(@Param("email") String email,
                                                      @Param("role") String role,
                                                      Pageable pageable);
}
