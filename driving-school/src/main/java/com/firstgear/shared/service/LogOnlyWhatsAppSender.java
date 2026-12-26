package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Fallback WhatsApp sender until a WhatsApp provider is configured.
 * Never logs phone numbers, message bodies, or tokens.
 */
@Component
public class LogOnlyWhatsAppSender implements WhatsAppSender {

    private static final Logger log = LoggerFactory.getLogger(LogOnlyWhatsAppSender.class);

    @Override
    public void send(Notification notification) {
        log.info("WHATSAPP_LOG_ONLY [notificationId={}, priority={}, template={}, refType={}, refId={}, role={}]",
                notification.getId(),
                notification.getPriority(),
                notification.getTemplateCode(),
                notification.getRefType(),
                notification.getRefId(),
                notification.getRecipientRole());
    }
}
