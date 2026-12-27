package com.odoo.auth.email.service;

import com.odoo.auth.config.AppMailProperties;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

/**
 * Sends plain, clean multipart (plain text + HTML) authentication emails asynchronously via SMTP
 * (Brevo in production, or Mailpit in local dev). Never logs tokens, full links, or credentials,
 * and swallows delivery failures so callers never leak account existence or roll back signup.
 */
@Service
public class BrevoSmtpEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(BrevoSmtpEmailSender.class);
    private static final Pattern TOKEN_QUERY_PARAM = Pattern.compile("token=[^\\s&\"'<>]+");

    private static final String VERIFY_SUBJECT = "Verify your email address";
    private static final String RESET_SUBJECT = "Reset your password";

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final AppMailProperties mailProperties;
    private final String smtpHost;

    public BrevoSmtpEmailSender(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            AppMailProperties mailProperties,
            @Value("${spring.mail.host:}") String smtpHost
    ) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailProperties = mailProperties;
        this.smtpHost = smtpHost;
    }

    @Async
    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String verificationLink) {
        String greeting = buildGreeting(fullName);
        String escapedGreeting = HtmlUtils.htmlEscape(greeting);
        String escapedLink = HtmlUtils.htmlEscape(verificationLink);

        String plainText = greeting + "\n\n"
                + "Please verify your email address by opening the link below:\n"
                + verificationLink + "\n\n"
                + "This link expires in 24 hours and can only be used once.\n"
                + "If you did not create an account, you can safely ignore this email.\n";

        String htmlText = """
                <!DOCTYPE html>
                <html lang="en">
                <body style="font-family: Arial, sans-serif; color: #222222; line-height: 1.5; max-width: 560px; margin: 0 auto; padding: 24px;">
                  <p>%s</p>
                  <p>Please verify your email address by clicking the link below:</p>
                  <p><a href="%s" style="color: #0b57d0;">Verify email address</a></p>
                  <p style="font-size: 13px; color: #555555;">If the link does not work, copy and paste this URL into your browser:</p>
                  <p style="font-size: 13px; color: #555555; word-break: break-all;">%s</p>
                  <p style="font-size: 13px; color: #555555;">This link expires in 24 hours and can only be used once.</p>
                  <p style="font-size: 13px; color: #555555;">If you did not create an account, you can safely ignore this email.</p>
                </body>
                </html>
                """.formatted(escapedGreeting, escapedLink, escapedLink);

        sendEmail("verification", recipientEmail, VERIFY_SUBJECT, plainText, htmlText, verificationLink);
    }

    @Async
    @Override
    public void sendPasswordResetEmail(String recipientEmail, String fullName, String resetLink) {
        String greeting = buildGreeting(fullName);
        String escapedGreeting = HtmlUtils.htmlEscape(greeting);
        String escapedLink = HtmlUtils.htmlEscape(resetLink);

        String plainText = greeting + "\n\n"
                + "We received a request to reset your password. Open the link below to choose a new password:\n"
                + resetLink + "\n\n"
                + "This link expires in 15 minutes and can only be used once.\n"
                + "If you did not request a password reset, you can safely ignore this email.\n";

        String htmlText = """
                <!DOCTYPE html>
                <html lang="en">
                <body style="font-family: Arial, sans-serif; color: #222222; line-height: 1.5; max-width: 560px; margin: 0 auto; padding: 24px;">
                  <p>%s</p>
                  <p>We received a request to reset your password. Click the link below to choose a new password:</p>
                  <p><a href="%s" style="color: #0b57d0;">Reset password</a></p>
                  <p style="font-size: 13px; color: #555555;">If the link does not work, copy and paste this URL into your browser:</p>
                  <p style="font-size: 13px; color: #555555; word-break: break-all;">%s</p>
                  <p style="font-size: 13px; color: #555555;">This link expires in 15 minutes and can only be used once.</p>
                  <p style="font-size: 13px; color: #555555;">If you did not request a password reset, you can safely ignore this email.</p>
                </body>
                </html>
                """.formatted(escapedGreeting, escapedLink, escapedLink);

        sendEmail("password reset", recipientEmail, RESET_SUBJECT, plainText, htmlText, resetLink);
    }

    private void sendEmail(
            String emailType,
            String recipientEmail,
            String subject,
            String plainText,
            String htmlText,
            String sensitiveLink
    ) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        String fromAddress = mailProperties.from();
        if (mailSender == null || smtpHost == null || smtpHost.isBlank()) {
            log.error("Cannot send {} email: SMTP host (BREVO_SMTP_HOST) is not configured.", emailType);
            return;
        }
        if (fromAddress == null || fromAddress.isBlank()) {
            log.error("Cannot send {} email: sender address (MAIL_FROM) is not configured.", emailType);
            return;
        }
        if (recipientEmail == null || recipientEmail.isBlank()) {
            log.error("Cannot send {} email: recipient address is missing.", emailType);
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    message,
                    MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                    StandardCharsets.UTF_8.name()
            );
            helper.setFrom(fromAddress.trim());
            helper.setTo(recipientEmail);
            helper.setSubject(subject);
            helper.setText(plainText, htmlText);
            mailSender.send(message);
        } catch (MessagingException | RuntimeException ex) {
            log.error("Failed to send {} email ({}): {}",
                    emailType, ex.getClass().getSimpleName(), sanitizeErrorMessage(ex, sensitiveLink));
        }
    }

    private static String buildGreeting(String fullName) {
        if (fullName == null) {
            return "Hi,";
        }
        String sanitized = fullName.replace("\r", " ").replace("\n", " ").trim();
        return sanitized.isEmpty() ? "Hi," : "Hi " + sanitized + ",";
    }

    private static String sanitizeErrorMessage(Throwable ex, String sensitiveLink) {
        String message = ex.getMessage();
        if (message == null || message.isBlank()) {
            return "no details";
        }
        String sanitized = sensitiveLink == null || sensitiveLink.isEmpty()
                ? message
                : message.replace(sensitiveLink, "[redacted]");
        if (sensitiveLink != null) {
            int queryIdx = sensitiveLink.indexOf("?token=");
            if (queryIdx >= 0) {
                String rawToken = sensitiveLink.substring(queryIdx + "?token=".length());
                if (!rawToken.isEmpty()) {
                    sanitized = sanitized.replace(rawToken, "[redacted]");
                }
            }
        }
        return TOKEN_QUERY_PARAM.matcher(sanitized).replaceAll("token=[redacted]");
    }
}
