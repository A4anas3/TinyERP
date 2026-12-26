package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;

/**
 * Outbound message delivery abstraction.
 * Development uses LogOnlyMessageSender; swap with SMS/WhatsApp/Email providers in production.
 */
public interface MessageSender {
    void send(Notification notification);
}
