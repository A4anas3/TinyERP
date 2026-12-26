package com.odoo.auth;

import com.odoo.auth.config.AppMailProperties;
import com.odoo.auth.email.service.BrevoApiEmailSender;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class BrevoApiEmailSenderTest {
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final AppMailProperties properties = new AppMailProperties("school@example.org");
    private final BrevoApiEmailSender sender = new BrevoApiEmailSender(builder.build(), properties, "test-key");

    @Test
    void sendsBothTemplatesOverHttps() {
        for (String subject : new String[]{"Verify your email address", "Reset your password"}) {
            server.expect(requestTo("https://api.brevo.com/v3/smtp/email"))
                    .andExpect(method(org.springframework.http.HttpMethod.POST))
                    .andExpect(header("api-key", "test-key"))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.sender.email").value("school@example.org"))
                    .andExpect(jsonPath("$.to[0].email").value("user@example.org"))
                    .andExpect(jsonPath("$.subject").value(subject))
                    .andExpect(jsonPath("$.htmlContent").value(org.hamcrest.Matchers.containsString("A &amp; B")))
                    .andExpect(jsonPath("$.textContent").value(org.hamcrest.Matchers.containsString(
                            subject.startsWith("Verify") ? "/verify?token=test" : "/reset?token=test")))
                    .andRespond(withStatus(HttpStatus.CREATED));
        }
        sender.sendVerificationEmail("user@example.org", "A & B", "https://example.org/verify?token=test");
        sender.sendPasswordResetEmail("user@example.org", "A & B", "https://example.org/reset?token=test");
        server.verify();
    }

    @Test
    void providerRejectionDoesNotEscape() {
        server.expect(anything()).andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        sender.sendVerificationEmail("user@example.org", "User", "https://example.org/verify");
        server.verify();
    }

    @Test
    void missingKeyMakesNoRequest() {
        new BrevoApiEmailSender(builder.build(), properties, "")
                .sendPasswordResetEmail("user@example.org", "User", "https://example.org/reset");
        server.verify();
    }
}
