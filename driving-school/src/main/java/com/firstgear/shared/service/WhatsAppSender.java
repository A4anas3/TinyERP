package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;

/**
 * Outbound WhatsApp channel abstraction.
 */
public interface WhatsAppSender {
    void send(Notification notification);

    default boolean isProviderAvailable() {
        return false;
    }
}
