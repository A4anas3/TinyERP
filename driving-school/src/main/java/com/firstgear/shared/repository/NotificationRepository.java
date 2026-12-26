package com.firstgear.shared.repository;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationStatus;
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

    @Query("""
            SELECT n FROM Notification n
            WHERE n.status = :status
              AND n.scheduledFor <= :now
              AND n.attempts < :maxAttempts
            ORDER BY CASE WHEN n.priority = com.firstgear.shared.entity.NotificationPriority.URGENT THEN 0 ELSE 1 END,
                     n.scheduledFor ASC
            """)
    List<Notification> findDueNotifications(@Param("status") NotificationStatus status,
                                            @Param("now") Instant now,
                                            @Param("maxAttempts") int maxAttempts,
                                            Pageable pageable);

    @Query("""
            SELECT new com.firstgear.shared.dto.response.NotificationResponse(
                n.id, n.channel, n.recipientRole, n.templateCode, n.title, n.body,
                n.priority, n.refType, n.refId, n.scheduledFor, n.status, n.sentAt, n.readAt, n.createdAt
            )
            FROM Notification n
            WHERE (:email IS NOT NULL AND lower(n.recipientEmail) = lower(:email))
               OR (:role IS NOT NULL AND n.recipientRole = :role AND n.recipientEmail IS NULL
                   AND n.channel = com.firstgear.shared.entity.NotificationChannel.IN_APP)
            ORDER BY n.createdAt DESC
            """)
    Page<NotificationResponse> findForRecipient(@Param("email") String email,
                                                @Param("role") String role,
                                                Pageable pageable);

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
            ORDER BY n.createdAt DESC
            """)
    Page<NotificationResponse> findUnreadForRecipient(@Param("email") String email,
                                                      @Param("role") String role,
                                                      Pageable pageable);
}
