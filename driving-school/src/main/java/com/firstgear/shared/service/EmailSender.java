package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;

/**
 * Outbound email channel abstraction.
 */
public interface EmailSender {
    void send(Notification notification);
}
