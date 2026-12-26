package com.firstgear.shared.service;

import java.util.UUID;

/**
 * Internal shared event fired when an URGENT notification is enqueued.
 * Handled AFTER_COMMIT by NotificationSenderJob so it is dispatched immediately (S3).
 */
record UrgentNotificationEnqueued(UUID notificationId) {
}
