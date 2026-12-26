package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;

/**
 * Outbound message delivery abstraction.
 * RoutingMessageSender delegates to EmailSender, SmsSender, and WhatsAppSender.
 */
public interface MessageSender {
    void send(Notification notification);
}
