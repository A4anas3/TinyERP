package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;

/**
 * Outbound SMS channel abstraction.
 */
public interface SmsSender {
    void send(Notification notification);

    default boolean isProviderAvailable() {
        return false;
    }
}
