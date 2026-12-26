package com.odoo.auth.support;

import com.odoo.auth.email.service.EmailSender;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

public class CapturingEmailSender implements EmailSender {

    private final List<SentEmail> verificationEmails = new CopyOnWriteArrayList<>();
    private final List<SentEmail> resetEmails = new CopyOnWriteArrayList<>();
    private final AtomicReference<RuntimeException> failureToThrow = new AtomicReference<>();

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String verificationLink) {
        RuntimeException failure = failureToThrow.get();
        if (failure != null) {
            throw failure;
        }
        verificationEmails.add(new SentEmail(recipientEmail, fullName, verificationLink, extractToken(verificationLink)));
    }

    @Override
    public void sendPasswordResetEmail(String recipientEmail, String fullName, String resetLink) {
        RuntimeException failure = failureToThrow.get();
        if (failure != null) {
            throw failure;
        }
        resetEmails.add(new SentEmail(recipientEmail, fullName, resetLink, extractToken(resetLink)));
    }

    public List<SentEmail> verificationEmailsFor(String email) {
        return verificationEmails.stream()
                .filter(e -> e.recipientEmail().equalsIgnoreCase(email))
                .toList();
    }

    public List<SentEmail> resetEmailsFor(String email) {
        return resetEmails.stream()
                .filter(e -> e.recipientEmail().equalsIgnoreCase(email))
                .toList();
    }

    public String latestVerificationToken(String email) {
        List<SentEmail> emails = verificationEmailsFor(email);
        if (emails.isEmpty()) {
            throw new AssertionError("No verification email captured for " + email);
        }
        return emails.getLast().token();
    }

    public String latestResetToken(String email) {
        List<SentEmail> emails = resetEmailsFor(email);
        if (emails.isEmpty()) {
            throw new AssertionError("No password reset email captured for " + email);
        }
        return emails.getLast().token();
    }

    public void failNextCallsWith(RuntimeException exception) {
        failureToThrow.set(exception);
    }

    public void clear() {
        verificationEmails.clear();
        resetEmails.clear();
        failureToThrow.set(null);
    }

    private static String extractToken(String link) {
        String query = URI.create(link).getRawQuery();
        if (query == null) {
            throw new IllegalArgumentException("Email link missing query string: " + link);
        }
        for (String param : query.split("&")) {
            int eq = param.indexOf('=');
            if (eq > 0 && "token".equals(param.substring(0, eq))) {
                return URLDecoder.decode(param.substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        throw new IllegalArgumentException("Email link missing token parameter");
    }

    public record SentEmail(
            String recipientEmail,
            String fullName,
            String link,
            String token
    ) {
    }
}
