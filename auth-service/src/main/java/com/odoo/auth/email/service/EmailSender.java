package com.odoo.auth.email.service;

/**
 * Abstraction for sending transactional authentication emails (verification and password reset).
 * Implementations must avoid logging tokens or full links and must not fail caller requests.
 */
public interface EmailSender {

    void sendVerificationEmail(String recipientEmail, String fullName, String verificationLink);

    void sendPasswordResetEmail(String recipientEmail, String fullName, String resetLink);
}
