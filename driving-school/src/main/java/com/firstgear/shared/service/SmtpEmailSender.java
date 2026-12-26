package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Sends real emails via Spring Mail (Mailpit locally) when spring.mail.host is configured.
 * Never logs message bodies, tokens, or signed links.
 */
@Component
public class SmtpEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailSender.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String fromAddress;
    private final boolean mailConfigured;

    public SmtpEmailSender(ObjectProvider<JavaMailSender> mailSenderProvider,
                           @Value("${app.notifications.mail-from:no-reply@firstgear.local}") String fromAddress,
                           @Value("${spring.mail.host:}") String mailHost) {
        this.mailSenderProvider = mailSenderProvider;
        this.fromAddress = fromAddress;
        this.mailConfigured = mailHost != null && !mailHost.isBlank();
    }

    @Override
    public void send(Notification notification) {
        String recipient = notification.getRecipientEmail();
        if (recipient == null || recipient.isBlank()) {
            log.warn("EMAIL_SKIP_NO_ADDRESS [notificationId={}, template={}, refType={}, refId={}]",
                    notification.getId(), notification.getTemplateCode(),
                    notification.getRefType(), notification.getRefId());
            return;
        }
        JavaMailSender mailSender = mailConfigured ? mailSenderProvider.getIfAvailable() : null;
        if (mailSender == null) {
            log.info("EMAIL_LOG_ONLY [notificationId={}, template={}, refType={}, refId={}, role={}]",
                    notification.getId(), notification.getTemplateCode(),
                    notification.getRefType(), notification.getRefId(), notification.getRecipientRole());
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(recipient.trim());
        String subject = (notification.getTitle() == null || notification.getTitle().isBlank())
                ? "FirstGear Notification"
                : notification.getTitle();
        message.setSubject(subject);
        message.setText(notification.getBody());
        mailSender.send(message);

        log.info("EMAIL_SENT [notificationId={}, template={}, refType={}, refId={}]",
                notification.getId(), notification.getTemplateCode(),
                notification.getRefType(), notification.getRefId());
    }
}
