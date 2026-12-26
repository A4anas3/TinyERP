package com.firstgear.shared.service;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.entity.NotificationStatus;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.mapper.NotificationMapper;
import com.firstgear.shared.repository.NotificationRepository;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.SortValidator;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class NotificationService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "scheduledFor", "priority", "status", "sentAt", "readAt"
    );
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "createdAt");

    private final NotificationRepository notificationRepository;
    private final NotificationMapper notificationMapper;
    private final CurrentUserProvider currentUserProvider;
    private final JdbcTemplate jdbcTemplate;
    private final ApplicationEventPublisher eventPublisher;

    public NotificationService(NotificationRepository notificationRepository,
                               NotificationMapper notificationMapper,
                               CurrentUserProvider currentUserProvider,
                               JdbcTemplate jdbcTemplate,
                               ApplicationEventPublisher eventPublisher) {
        this.notificationRepository = notificationRepository;
        this.notificationMapper = notificationMapper;
        this.currentUserProvider = currentUserProvider;
        this.jdbcTemplate = jdbcTemplate;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Enqueues a notification inside the caller's transaction using ON CONFLICT DO NOTHING (S16).
     * Concurrent calls with the same dedupeKey never abort the caller's PostgreSQL transaction.
     * URGENT due notifications are dispatched immediately after commit (S3).
     */
    @Transactional
    public Optional<Notification> enqueue(EnqueueCommand cmd) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        Instant scheduledFor = cmd.scheduledFor() == null ? now : cmd.scheduledFor();
        NotificationPriority priority = cmd.priority() == null ? NotificationPriority.NORMAL : cmd.priority();
        String normalizedEmail = cmd.recipientEmail() == null ? null : cmd.recipientEmail().trim().toLowerCase(Locale.ROOT);
        String createdBy = currentUserProvider.currentEmailOrNull();

        int inserted = jdbcTemplate.update("""
                        INSERT INTO common.notification (
                            id, channel, recipient_role, recipient_name, recipient_phone, recipient_email,
                            template_code, title, body, priority, ref_type, ref_id, dedupe_key,
                            scheduled_for, next_attempt_at, status, attempts,
                            created_at, updated_at, created_by_email, version
                        ) VALUES (
                            ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, 0,
                            ?, ?, ?, 0
                        )
                        ON CONFLICT (dedupe_key) DO NOTHING
                        """,
                id,
                cmd.channel().name(),
                cmd.recipientRole(),
                cmd.recipientName(),
                cmd.recipientPhone(),
                normalizedEmail,
                cmd.templateCode(),
                cmd.title(),
                cmd.body(),
                priority.name(),
                cmd.refType(),
                cmd.refId(),
                cmd.dedupeKey(),
                Timestamp.from(scheduledFor),
                Timestamp.from(scheduledFor),
                NotificationStatus.PENDING.name(),
                Timestamp.from(now),
                Timestamp.from(now),
                createdBy
        );
        if (inserted == 0) {
            return Optional.empty();
        }
        Notification saved = notificationRepository.findById(id)
                .orElseThrow(() -> new IllegalStateException("Inserted notification could not be loaded: " + id));
        if (priority == NotificationPriority.URGENT && !scheduledFor.isAfter(now.plusSeconds(5))) {
            eventPublisher.publishEvent(new UrgentNotificationEnqueued(id));
        }
        return Optional.of(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> listMine(boolean unreadOnly, Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        Pageable safePageable = SortValidator.validateAndDefault(pageable, ALLOWED_SORT_FIELDS, DEFAULT_SORT);
        String roleFilter = sharedInboxRole(user);
        Page<NotificationResponse> page = unreadOnly
                ? notificationRepository.findUnreadForRecipient(user.email(), roleFilter, safePageable)
                : notificationRepository.findForRecipient(user.email(), roleFilter, safePageable);
        return PageResponse.from(page);
    }

    @Transactional
    public NotificationResponse markRead(UUID id) {
        CurrentUser user = currentUserProvider.require();
        Notification n = notificationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("NOTIFICATION_NOT_FOUND", "Notification not found."));
        boolean ownsByEmail = n.getRecipientEmail() != null && user.email() != null
                && n.getRecipientEmail().equalsIgnoreCase(user.email());
        String sharedRole = sharedInboxRole(user);
        boolean ownsByRole = n.getRecipientEmail() == null && sharedRole != null
                && n.getChannel() == NotificationChannel.IN_APP
                && sharedRole.equalsIgnoreCase(n.getRecipientRole());
        if (!ownsByEmail && !ownsByRole && !user.isOwner()) {
            throw new ForbiddenException("FORBIDDEN", "You cannot modify another user's notification.");
        }
        if (n.getReadAt() == null) {
            n.setReadAt(Instant.now());
            n = notificationRepository.save(n);
        }
        return notificationMapper.toResponse(n);
    }

    /**
     * Role whose shared in-app inbox the caller may read. Learners and parents have none: a message to one learner
     * often has only a phone number, and matching it by role would show it to every learner.
     */
    private static String sharedInboxRole(CurrentUser user) {
        if (user.isStaffOrOwner()) {
            return AppRole.STAFF.name();
        }
        return user.isInstructor() ? AppRole.INSTRUCTOR.name() : null;
    }

    public record EnqueueCommand(
            NotificationChannel channel,
            String recipientRole,
            String recipientName,
            String recipientPhone,
            String recipientEmail,
            String templateCode,
            String title,
            String body,
            NotificationPriority priority,
            String refType,
            UUID refId,
            String dedupeKey,
            Instant scheduledFor
    ) {
    }
}
