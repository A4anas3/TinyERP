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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final NotificationMapper notificationMapper;
    private final CurrentUserProvider currentUserProvider;

    public NotificationService(NotificationRepository notificationRepository,
                               NotificationMapper notificationMapper,
                               CurrentUserProvider currentUserProvider) {
        this.notificationRepository = notificationRepository;
        this.notificationMapper = notificationMapper;
        this.currentUserProvider = currentUserProvider;
    }

    /**
     * Enqueues a notification inside the caller's transaction.
     * Skips silently if the dedupeKey already exists so reminders are never sent twice.
     */
    @Transactional
    public Optional<Notification> enqueue(EnqueueCommand cmd) {
        if (notificationRepository.existsByDedupeKey(cmd.dedupeKey())) {
            return Optional.empty();
        }
        Notification notification = Notification.builder()
                .channel(cmd.channel())
                .recipientRole(cmd.recipientRole())
                .recipientName(cmd.recipientName())
                .recipientPhone(cmd.recipientPhone())
                .recipientEmail(cmd.recipientEmail() == null ? null : cmd.recipientEmail().trim().toLowerCase(Locale.ROOT))
                .templateCode(cmd.templateCode())
                .title(cmd.title())
                .body(cmd.body())
                .priority(cmd.priority() == null ? NotificationPriority.NORMAL : cmd.priority())
                .refType(cmd.refType())
                .refId(cmd.refId())
                .dedupeKey(cmd.dedupeKey())
                .scheduledFor(cmd.scheduledFor() == null ? Instant.now() : cmd.scheduledFor())
                .status(NotificationStatus.PENDING)
                .attempts(0)
                .build();
        return Optional.of(notificationRepository.save(notification));
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> listMine(boolean unreadOnly, Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        String roleFilter = sharedInboxRole(user);
        Page<NotificationResponse> page = unreadOnly
                ? notificationRepository.findUnreadForRecipient(user.email(), roleFilter, pageable)
                : notificationRepository.findForRecipient(user.email(), roleFilter, pageable);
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
