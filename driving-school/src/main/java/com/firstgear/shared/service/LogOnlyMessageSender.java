package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Development-only message sender.
 * Never logs ID numbers, tokens, or signed file links.
 */
@Component
public class LogOnlyMessageSender implements MessageSender {

    private static final Logger log = LoggerFactory.getLogger(LogOnlyMessageSender.class);

    @Override
    public void send(Notification notification) {
        log.info("NOTIFICATION_SEND [channel={}, priority={}, template={}, refType={}, refId={}, role={}]",
                notification.getChannel(),
                notification.getPriority(),
                notification.getTemplateCode(),
                notification.getRefType(),
                notification.getRefId(),
                notification.getRecipientRole());
    }
}
