package com.odoo.auth.email.service;

import com.odoo.auth.config.AppMailProperties;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;

@Service
public class BrevoApiEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(BrevoApiEmailSender.class);
    private static final String ENDPOINT = "https://api.brevo.com/v3/smtp/email";

    private static final String VERIFY_SUBJECT = "Verify your email address";
    private static final String RESET_SUBJECT = "Reset your password";

    private final RestClient client;
    private final String apiKey;
    private final String from;

    public BrevoApiEmailSender(@Qualifier("brevoClient") RestClient client,
                               AppMailProperties mailProperties,
                               @Value("${app.mail.api-key:}") String apiKey) {
        this.client = client;
        this.apiKey = apiKey.strip();
        this.from = mailProperties.from() == null ? "" : mailProperties.from().strip();
        if (this.apiKey.isEmpty() || from.isEmpty()) {
            log.warn("Auth email delivery requires BREVO_API_KEY and MAIL_FROM.");
        }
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

        sendEmail("verification", recipientEmail, VERIFY_SUBJECT, plainText, htmlText);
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

        sendEmail("password reset", recipientEmail, RESET_SUBJECT, plainText, htmlText);
    }

    private void sendEmail(String emailType, String recipientEmail, String subject,
                           String plainText, String htmlText) {
        if (apiKey.isEmpty() || from.isEmpty() || recipientEmail == null || recipientEmail.isBlank()) {
            log.error("Cannot send {} email. Check BREVO_API_KEY, MAIL_FROM and recipient.", emailType);
            return;
        }
        try {
            client.post().uri(ENDPOINT)
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "sender", Map.of("email", from),
                            "to", List.of(Map.of("email", recipientEmail.strip())),
                            "subject", subject,
                            "textContent", plainText,
                            "htmlContent", htmlText))
                    .retrieve()
                    .onStatus(status -> !status.is2xxSuccessful(), (request, response) ->
                            log.error("Brevo rejected {} email (HTTP {}).", emailType, response.getStatusCode().value()))
                    .toBodilessEntity();
        } catch (RuntimeException ex) {
            // Provider messages can include the recipient, token or request details.
            log.error("Failed to send {} email ({}).", emailType, ex.getClass().getSimpleName());
        }
    }

    private static String buildGreeting(String fullName) {
        if (fullName == null) {
            return "Hi,";
        }
        String sanitized = fullName.replace("\r", " ").replace("\n", " ").trim();
        return sanitized.isEmpty() ? "Hi," : "Hi " + sanitized + ",";
    }
}
