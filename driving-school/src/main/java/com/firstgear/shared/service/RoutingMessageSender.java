package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/**
 * Dispatches notifications to the appropriate channel sender.
 * SMS uses WhatsApp when there is no SMS provider but the WhatsApp bridge is configured.
 * When no phone provider can be used and an email address exists, falls back to email delivery (S2).
 */
@Component
@Primary
public class RoutingMessageSender implements MessageSender {

    private final EmailSender emailSender;
    private final SmsSender smsSender;
    private final WhatsAppSender whatsAppSender;

    public RoutingMessageSender(EmailSender emailSender,
                                SmsSender smsSender,
                                WhatsAppSender whatsAppSender) {
        this.emailSender = emailSender;
        this.smsSender = smsSender;
        this.whatsAppSender = whatsAppSender;
    }

    @Override
    public void send(Notification notification) {
        NotificationChannel channel = notification.getChannel();
        boolean hasEmail = notification.getRecipientEmail() != null
                && !notification.getRecipientEmail().isBlank();
        boolean canWhatsApp = whatsAppSender.isProviderAvailable()
                && notification.getRecipientPhone() != null
                && !notification.getRecipientPhone().isBlank();
        switch (channel) {
            case IN_APP -> {
                // Persisted in common.notification; urgent IN_APP alerts are pushed via SSE.
            }
            case EMAIL -> emailSender.send(notification);
            case SMS -> {
                if (smsSender.isProviderAvailable()) {
                    smsSender.send(notification);
                } else if (canWhatsApp) {
                    whatsAppSender.send(notification);
                } else if (hasEmail) {
                    emailSender.send(notification);
                } else {
                    smsSender.send(notification);
                }
            }
            case WHATSAPP -> {
                if (canWhatsApp) {
                    whatsAppSender.send(notification);
                } else if (hasEmail) {
                    emailSender.send(notification);
                } else {
                    whatsAppSender.send(notification);
                }
            }
        }
    }
}
